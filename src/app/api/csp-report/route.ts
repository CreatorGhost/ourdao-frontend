import { NextResponse } from 'next/server'

/** Accept browser CSP reports without exposing their contents to the client. */
export async function POST(request: Request) {
  // Consume the body so the request is fully read; logging is intentionally
  // left to the hosting platform to avoid turning attacker-controlled report
  // fields into application logs.
  await request.arrayBuffer()
  return new NextResponse(null, { status: 204 })
}

export function GET() {
  return NextResponse.json({ error: 'CSP reports require POST' }, { status: 405 })
}
