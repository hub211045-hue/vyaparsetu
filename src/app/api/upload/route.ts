import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

const MIME_TO_EXT: Record<string, { ext: string; mime: string }> = {
  "image/jpeg": { ext: "jpg", mime: "image/jpeg" },
  "image/jpg": { ext: "jpg", mime: "image/jpeg" },
  "image/png": { ext: "png", mime: "image/png" },
  "image/webp": { ext: "webp", mime: "image/webp" },
  "image/gif": { ext: "gif", mime: "image/gif" },
  "image/svg+xml": { ext: "svg", mime: "image/svg+xml" },
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
};

const MAX_SIZE_BYTES = 3 * 1024 * 1024; // 3 MB (serverless-safe payload limit)

export async function POST(req: NextRequest) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    if (file.size === 0 || file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Image must be between 1 byte and 3 MB" },
        { status: 400 }
      );
    }

    const dotIndex = file.name.lastIndexOf(".");
    const rawExt = dotIndex >= 0 ? file.name.slice(dotIndex + 1).toLowerCase() : "";
    const mapped = MIME_TO_EXT[file.type];
    const ext = mapped?.ext || rawExt;
    const mimeType = mapped?.mime || EXT_TO_MIME[ext];

    if (!ext || !mimeType || !["jpg", "jpeg", "png", "webp", "gif", "svg"].includes(ext)) {
      return NextResponse.json(
        { error: "Supported formats: JPG, PNG, WEBP, GIF, SVG" },
        { status: 400 }
      );
    }

    const safeExt = ext === "jpeg" ? "jpg" : ext;
    const randomBytes = new Uint8Array(6);
    crypto.getRandomValues(randomBytes);
    const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const filename = `vs-${Date.now()}-${hex}.${safeExt}`;
    const bytes = new Uint8Array(await file.arrayBuffer());

    await prisma.uploadedAsset.create({
      data: {
        filename,
        mimeType,
        size: bytes.byteLength,
        data: bytes,
      },
    });

    return NextResponse.json(
      { url: `/api/uploads/${filename}`, filename },
      { status: 201 }
    );
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
