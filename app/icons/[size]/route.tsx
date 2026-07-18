import { ImageResponse } from "next/og";
import { AppIconMark } from "@/lib/app-icon";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ size: "192" }, { size: "512" }];
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size } = await params;
  const px = Number(size);

  return new ImageResponse(<AppIconMark size={px} />, {
    width: px,
    height: px,
  });
}
