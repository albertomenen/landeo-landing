import {NextRequest,NextResponse} from "next/server";
import {priceRegion} from "../../../lib/regional-pricing";

// Which price list to show, from the visitor's IP country (the same signal
// Stripe uses to pick the charged currency). Language is deliberately ignored.
export function GET(request:NextRequest){
  let country=request.headers.get("cf-ipcountry")??request.headers.get("x-vercel-ip-country");
  // Local testing only: /api/pricing-region?country=MX
  if(process.env.NODE_ENV==="development")country=request.nextUrl.searchParams.get("country")??country;
  return NextResponse.json({region:priceRegion(country)},{headers:{"Cache-Control":"private, no-store"}});
}
