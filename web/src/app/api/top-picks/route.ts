import { NextResponse } from "next/server";
import { API_BASE } from "@/lib/constants";

export async function GET(req: Request) {
  const n = new URL(req.url).searchParams.get("n") ?? "10";
  try {
    const r = await fetch(`${API_BASE}/top-picks?n=${encodeURIComponent(n)}`, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(90000),
    });
    if (!r.ok) return NextResponse.json({ error: "top picks unavailable" }, { status: 502 });
    return NextResponse.json(await r.json());
  } catch {
    return NextResponse.json({ error: "top picks unavailable" }, { status: 502 });
  }
}
