import QRCode from "qrcode";

export async function GET(req: Request, { params }: { params: { code: string } }) {
  const url = new URL(req.url);
  const size = Math.min(2048, Math.max(128, Number(url.searchParams.get("size") ?? 512)));
  const base = process.env.NEXT_PUBLIC_APP_URL || `${url.protocol}//${url.host}`;
  const png = await QRCode.toBuffer(`${base}/q/${encodeURIComponent(params.code)}`, {
    width: size, margin: 2, errorCorrectionLevel: "M", color: { dark: "#0b0d13", light: "#ffffff" },
  });
  const headers: Record<string, string> = { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" };
  if (url.searchParams.get("download")) headers["Content-Disposition"] = `attachment; filename="carebridge-qr-${params.code}.png"`;
  return new Response(new Uint8Array(png), { headers });
}
