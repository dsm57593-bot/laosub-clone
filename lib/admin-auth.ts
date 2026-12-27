import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

export function authorizeAdmin(request: Request): NextResponse | null {
  const expected = process.env.ADMIN_SECRET_KEY;
  const provided = request.headers.get('x-admin-secret');

  if (!expected) {
    return NextResponse.json({ error: 'Admin secret is not configured on the server' }, { status: 503 });
  }

  if (!provided) {
    return NextResponse.json({ error: 'ລະຫັດແອັດມິນບໍ່ຖືກຕ້ອງ' }, { status: 401 });
  }

  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  if (expectedBuffer.length !== providedBuffer.length ||
      !timingSafeEqual(expectedBuffer, providedBuffer)) {
    return NextResponse.json({ error: 'ລະຫັດແອັດມິນບໍ່ຖືກຕ້ອງ' }, { status: 401 });
  }

  return null;
}
