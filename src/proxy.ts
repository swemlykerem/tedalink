import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();

  const login = new URL("/giris", request.url);
  login.searchParams.set("sonra", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/uretici", "/malzemeler", "/malzeme/:path*", "/assistant", "/talepler",
    "/deliveries", "/suppliers/:path*", "/sepet", "/settings", "/tedarikci/:path*",
    "/hesabim/:path*", "/firma-olustur",
    "/stok",
    "/uretim",
    "/ice-aktar",
  ],
};
