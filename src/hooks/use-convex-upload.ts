"use client";

import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useCallback } from "react";

export function useConvexUpload() {
  const generateUploadUrl = useMutation(api.storage.generateUploadUrl);

  const uploadImage = useCallback(
    async (base64Data: string): Promise<string> => {
      const uploadUrl = await generateUploadUrl();

      const binaryString = atob(base64Data);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const response = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: bytes,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.status}`);
      }

      const { storageId } = await response.json();
      return storageId;
    },
    [generateUploadUrl]
  );

  return { uploadImage };
}
