import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { linkAuthenticatedIdentity } from "@/src/services/identity.service";

export async function POST(request: Request) {
  try {
    const result = await linkAuthenticatedIdentity(request);
    (await cookies()).delete("spoonling_auth_transition");
    console.info(JSON.stringify({
      event: "AUTH_LOGIN_SUCCESS",
      authUserId: result.user.id,
      profileId: result.profileId,
    }));
    return NextResponse.json({
      profileId: result.profileId,
      outcome: result.outcome,
      user: {
        id: result.user.id,
        email: result.user.email ?? null,
        metadata: result.user.user_metadata,
      },
    });
  } catch (error) {
    console.error(error);
    const unauthorized = error instanceof Error && error.message === "UNAUTHENTICATED";
    return NextResponse.json({ error: unauthorized ? "Authentication required" : "Unable to save personalization" },
      { status: unauthorized ? 401 : 500 });
  }
}
