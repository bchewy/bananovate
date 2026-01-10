# Bananovate (RoomThink)

An AI-powered room measurement and interior design visualization platform. Scan your room with a phone camera, get instant measurements via Gemini Live API, and generate photorealistic makeovers with consistent furniture placement.

## Features

- **Real-time Room Scanning** - Voice-guided camera scanning with Gemini Live API
- **AI Room Measurement** - Automatic dimension extraction using visual anchors (doors, windows)
- **Style-based Makeovers** - Transform rooms into Modern Minimal, Cozy Warm, or Scandinavian styles
- **Multi-perspective Consistency** - Same furniture placement across all camera angles
- **3D Visualization** - Interactive Three.js room preview with 18 furniture models
- **Segment Editor** - Edit and regenerate specific furniture pieces

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, Tailwind CSS 4
- **Backend**: Convex (serverless BaaS)
- **AI**: Google Gemini 2.0 Flash (analysis), Gemini 2.5 Flash Image (generation)
- **3D**: Three.js with GLB models
- **Real-time**: Gemini Live API (WebSocket)

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- Google AI API key (for Gemini)
- Convex account

### Installation

```bash
# Clone the repository
git clone https://github.com/bchewy/bananovate.git
cd bananovate

# Install dependencies
npm install

# Set up environment variables
cp .env.example .env.local
```

### Environment Variables

Create `.env.local` with:

```env
GOOGLE_AI_API_KEY=your_google_ai_api_key
NEXT_PUBLIC_CONVEX_URL=your_convex_deployment_url
CONVEX_DEPLOYMENT=your_convex_deployment_id
```

### Development

```bash
# Run Next.js + Convex in parallel
npm run dev

# Or run separately
npm run dev:next     # Next.js only (port 3000)
npm run dev:convex   # Convex backend only
```

Open [http://localhost:3000](http://localhost:3000) to see the app.

### Build & Deploy

```bash
npm run build   # Deploy Convex + build Next.js
npm run start   # Run production server
npm run lint    # Run ESLint
```

## Project Structure

```
bananovate/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── scan/               # Camera capture + Gemini Live
│   │   ├── results/            # Measurements + style picker
│   │   ├── makeover/           # Before/after viewer
│   │   ├── room-3d/            # 3D visualization
│   │   ├── ar/                 # AR preview (experimental)
│   │   └── api/                # Backend API routes
│   ├── components/             # React components
│   ├── hooks/                  # Custom React hooks
│   └── lib/                    # Utilities and types
├── convex/                     # Convex backend functions
├── kaelan/                     # Standalone 3D playground
└── public/                     # Static assets
```

## User Flow

```
Landing → Scan Room → Enter Anchor → View Measurements → Pick Style → Generate Makeover → View Before/After
```

1. **Scan** - Pan camera slowly across room walls with voice guidance
2. **Anchor** - Enter a known measurement (e.g., door width = 0.8m)
3. **Results** - View room sketch with dimension ranges
4. **Style** - Choose from 3 design presets
5. **Makeover** - AI generates redesigned room images
6. **Edit** - Optionally remove/replace furniture pieces

## API Routes

| Route | Purpose |
|-------|---------|
| `/api/gemini-token` | Get ephemeral token for Gemini Live |
| `/api/generate-room-concept` | AI generates furniture layout |
| `/api/generate-makeover-v2` | Transform room photo with furniture |
| `/api/analyze-room` | Estimate room dimensions |
| `/api/analyze-room-features` | Identify wall features |
| `/api/segment-image` | Object segmentation |
| `/api/generate-scene-graph` | Extract 3D layout from image |

## 3D Pipeline (Kaelan)

The `kaelan/` directory contains a standalone Three.js playground for testing 3D rendering:

```bash
cd kaelan && npm run dev    # Start Vite dev server
```

**18 Furniture Models**: Sofas (4), TV consoles (3), Coffee tables (3), Floor lamps (2), Shelving (3), Side tables (2), Rug (1)

**Scene Graph Structure**:
```javascript
{
  room: { width: 3.8, depth: 4.2, height: 2.6 },
  style: "japandi",
  objects: [{ id: "sofa", variant: "compact", material: "fabric_light" }]
}
```

## Design Styles

| Style | Description |
|-------|-------------|
| **Modern Minimal** | Clean lines, neutral palette, minimal furniture |
| **Cozy Warm** | Earth tones, textured fabrics, plants |
| **Scandinavian** | Light wood, white walls, functional simplicity |

## Architecture Highlights

- **Gemini Live WebSocket** - Real-time video streaming at 1 FPS with voice guidance
- **Tool Calling** - AI triggers `capture_keyframe`, `update_room_state`, `finalize_measurements`
- **Convex Backend** - Real-time database with file storage for images
- **Layout Validation** - Collision detection prevents furniture overlap
- **Retry Logic** - 3-attempt exponential backoff for image generation

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is private. All rights reserved.

## Acknowledgments

- [Google Gemini](https://ai.google.dev/) - AI models for analysis and generation
- [Convex](https://convex.dev/) - Backend as a Service
- [Three.js](https://threejs.org/) - 3D graphics library
- [Next.js](https://nextjs.org/) - React framework
