import { NextResponse } from "next/server";
import { listPaymentMethods } from "@/lib/saas/paymentStore";

export const runtime = "nodejs";

export async function GET() {
  try {
    const methods = await listPaymentMethods(false);
    return NextResponse.json({ methods });
  } catch {
    return NextResponse.json({ methods: [] });
  }
}
