import { checkPasscode, isClientSite, passcodeReady, signedInCookie, signedOutCookie } from "@/lib/auth";
import { allowPasscodeAttempt } from "@/lib/limits";

export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (isClientSite(req)) return res.status(404).json({ error: "Not found" });

  if (req.method === "DELETE") {
    res.setHeader("Set-Cookie", signedOutCookie());
    return res.status(200).json({ success: true });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  if (!passcodeReady()) {
    return res.status(503).json({ error: "The passcode hasn't been set up in Vercel yet, or it's shorter than 10 characters." });
  }
  if (!allowPasscodeAttempt(req)) {
    return res.status(429).json({ error: "Too many tries. Please wait 15 minutes and try again." });
  }
  if (!checkPasscode(req.body?.passcode)) {
    return res.status(401).json({ error: "That passcode isn't right. Please try again." });
  }
  res.setHeader("Set-Cookie", signedInCookie());
  return res.status(200).json({ success: true });
}
