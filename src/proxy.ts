import { NextRequest, NextResponse } from "next/server";
import { getHomeRouteForRole, SESSION_COOKIE, verifySessionToken } from "./lib/auth-token";

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Legacy /retailer/* alias -> /shopkeeper/*
  if (pathname === "/retailer" || pathname.startsWith("/retailer/")) {
    const rewritten = pathname.replace(/^\/retailer/, "/shopkeeper") + search;
    return NextResponse.redirect(new URL(rewritten, request.url));
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySessionToken(token) : null;

  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isProtected =
    pathname.startsWith("/wholesaler") ||
    pathname.startsWith("/shopkeeper") ||
    pathname.startsWith("/sales-rep") ||
    pathname.startsWith("/admin");

  if (isProtected && !session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthPage && session) {
    return NextResponse.redirect(new URL(getHomeRouteForRole(session.role), request.url));
  }

  if (session) {
    if (pathname.startsWith("/wholesaler") && session.role !== "WHOLESALER") {
      return NextResponse.redirect(new URL(getHomeRouteForRole(session.role), request.url));
    }
    if (pathname.startsWith("/shopkeeper") && session.role !== "SHOPKEEPER") {
      return NextResponse.redirect(new URL(getHomeRouteForRole(session.role), request.url));
    }
    if (pathname.startsWith("/sales-rep") && session.role !== "SALES_REP") {
      return NextResponse.redirect(new URL(getHomeRouteForRole(session.role), request.url));
    }
    if (pathname.startsWith("/admin") && session.role !== "ADMIN") {
      return NextResponse.redirect(new URL(getHomeRouteForRole(session.role), request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/wholesaler/:path*",
    "/shopkeeper/:path*",
    "/sales-rep/:path*",
    "/retailer/:path*",
    "/admin/:path*",
    "/login",
    "/register",
  ],
};
