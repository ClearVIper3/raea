import { BASE } from "/transport.js"
import { Button } from "@/components/ui/button"
import { Cat } from "./cat"

/** Nobody is signed in: one way in, and back to the page they asked for. */
export const SignIn = () => <main className="grid min-h-dvh place-items-center p-5"><div className="flex w-full max-w-xs flex-col items-center gap-5 text-center">
  <Cat className="size-12" /><h1 className="text-2xl font-semibold tracking-tight">Sign in to raea cloud</h1>
  <Button asChild className="h-10 w-full"><a href={`${BASE}/auth/login?via=google&return_to=${encodeURIComponent(location.href)}`}>Continue with Google</a></Button>
  <p className="text-sm text-pretty text-muted-foreground">Is your company new here? <a href="https://raea.cloud/#talk" className="text-foreground underline underline-offset-4">Talk to us</a>. The desktop app signs in on <a href="https://raea.io/account/" className="text-foreground underline underline-offset-4">raea.io</a>.</p></div></main>
