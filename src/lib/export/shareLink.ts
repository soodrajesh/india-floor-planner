import { sanitizeProject } from "@/lib/storage/persistence";
import type { Project } from "@/lib/types";

const PREFIX = "#plan=";
/** Browsers and chat apps start truncating around here. */
export const MAX_SHARE_LENGTH = 32_000;

const toBase64Url = (bytes: Uint8Array) => {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64Url = (text: string) => {
  const padded = text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(bytes as BufferSource);
  void writer.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}

/** The plan as a compressed URL fragment. Nothing is sent to a server: the plan lives entirely in the link. */
export async function encodeShareFragment(project: Project): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(project));
  return PREFIX + toBase64Url(await pipe(json, new CompressionStream("gzip")));
}

export function hasShareFragment(hash: string): boolean {
  return hash.startsWith(PREFIX);
}

/** Throws ProjectFormatError (via sanitize) or a plain Error when the link is damaged. */
export async function decodeShareFragment(hash: string): Promise<Project> {
  if (!hasShareFragment(hash)) throw new Error("Not a plan link");
  const bytes = await pipe(fromBase64Url(hash.slice(PREFIX.length)), new DecompressionStream("gzip"));
  return sanitizeProject(JSON.parse(new TextDecoder().decode(bytes)));
}
