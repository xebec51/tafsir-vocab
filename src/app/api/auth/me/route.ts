import { NextResponse } from "next/server";
import { getCurrentIdentity } from "@/lib/session";
import { getDailyStreak } from "@/lib/learner";

export async function GET() {
  const identity = await getCurrentIdentity();
  if (!identity) return NextResponse.json({ authenticated: false });
  const streak = identity.learner ? await getDailyStreak(identity.learner.id, identity.learner.lastStudyDate) : null;
  return NextResponse.json({
    authenticated: true,
    user: {
      id: identity.user.id,
      email: identity.user.email,
      username: identity.user.username,
      role: identity.user.role,
      displayName: identity.user.displayName ?? identity.user.username ?? identity.user.email?.split("@")[0] ?? "Learner"
    },
    progress: identity.learner ? {
      xp: identity.learner.xp,
      streakDays: streak?.current ?? 0,
      tafsirAttempts: identity.learner.tafsirAttempts,
      tafsirSuccessful: identity.learner.tafsirSuccessful
    } : null
  });
}
