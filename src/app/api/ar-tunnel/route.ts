import { NextResponse } from "next/server";
import { spawn, execSync } from "child_process";
import path from "path";

let ngrokProcess: ReturnType<typeof spawn> | null = null;
let cachedUrl: string | null = null;

interface NgrokTunnel {
  proto: string;
  public_url: string;
  config: {
    addr: string;
  };
}

// Check if ngrok is already running and get the URL for port 3000 (Next.js)
async function getNgrokUrl(): Promise<string | null> {
  try {
    const response = await fetch("http://127.0.0.1:4040/api/tunnels");
    if (response.ok) {
      const data = await response.json();
      // Find HTTPS tunnel that's forwarding to port 3000 (Next.js)
      const tunnel = data.tunnels?.find(
        (t: NgrokTunnel) =>
          t.proto === "https" &&
          (t.config?.addr?.includes("3000") || t.config?.addr?.includes(":3000"))
      );
      return tunnel?.public_url || null;
    }
  } catch {
    // ngrok not running
  }
  return null;
}

// Check if any ngrok tunnel is running (regardless of port)
async function isNgrokRunning(): Promise<boolean> {
  try {
    const response = await fetch("http://127.0.0.1:4040/api/tunnels");
    return response.ok;
  } catch {
    return false;
  }
}

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("session");

  // First check if ngrok is already running
  const existingUrl = await getNgrokUrl();
  if (existingUrl) {
    cachedUrl = existingUrl;
    const arUrl = sessionId ? `${existingUrl}/ar?session=${sessionId}` : existingUrl;
    return NextResponse.json({
      url: arUrl,
      status: "running",
    });
  }

  // Check if we have a cached URL and the process is still alive
  if (cachedUrl && ngrokProcess && !ngrokProcess.killed) {
    const arUrl = sessionId ? `${cachedUrl}/ar?session=${sessionId}` : cachedUrl;
    return NextResponse.json({
      url: arUrl,
      status: "running",
    });
  }

  return NextResponse.json({
    url: null,
    status: "stopped",
    message: "ngrok is not running. Start it with POST request.",
  });
}

export async function POST(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const sessionId = searchParams.get("session");

  // Check if correct tunnel (port 3000) is already running
  const existingUrl = await getNgrokUrl();
  if (existingUrl) {
    cachedUrl = existingUrl;
    const arUrl = sessionId ? `${existingUrl}/ar?session=${sessionId}` : existingUrl;
    return NextResponse.json({
      url: arUrl,
      status: "running",
    });
  }

  // Start ngrok to tunnel the Next.js app
  const ngrokPath = path.join(process.cwd(), "kaelan", "ngrok");

  try {
    // Kill any existing ngrok process (might be on wrong port)
    const ngrokAlreadyRunning = await isNgrokRunning();
    if (ngrokAlreadyRunning) {
      console.log("[AR Tunnel] Killing existing ngrok (wrong port)");
      try {
        execSync("pkill -f ngrok", { stdio: "ignore" });
      } catch {
        // No existing process
      }
      // Wait a bit for process to die
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    console.log("[AR Tunnel] Starting ngrok on port 3000 (Next.js)");

    // Start ngrok on port 3000 (Next.js dev server)
    ngrokProcess = spawn(ngrokPath, ["http", "3000"], {
      detached: true,
      stdio: "ignore",
    });

    ngrokProcess.unref();

    // Wait for ngrok to start and get the URL
    let url: string | null = null;
    for (let i = 0; i < 15; i++) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      url = await getNgrokUrl();
      if (url) {
        console.log("[AR Tunnel] Got ngrok URL:", url);
        break;
      }
    }

    if (!url) {
      return NextResponse.json(
        {
          error: "Failed to get ngrok URL",
          message: "ngrok started but could not retrieve public URL.",
        },
        { status: 500 }
      );
    }

    cachedUrl = url;
    const arUrl = sessionId ? `${url}/ar?session=${sessionId}` : url;
    return NextResponse.json({
      url: arUrl,
      status: "started",
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "Failed to start ngrok",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(): Promise<NextResponse> {
  try {
    execSync("pkill -f ngrok", { stdio: "ignore" });
  } catch {
    // No process to kill
  }

  ngrokProcess = null;
  cachedUrl = null;

  return NextResponse.json({ status: "stopped" });
}