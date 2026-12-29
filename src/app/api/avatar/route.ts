import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient, getSupabaseUser } from '@/lib/supabase/server';
import { avatarBucket } from '@/lib/supabase/config';

export const runtime = 'nodejs';

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/** POST /api/avatar — multipart upload of a profile picture (field name "file"). */
export async function POST(req: NextRequest) {
  const user = await getSupabaseUser();
  if (!user) {
    return NextResponse.json(
      { error: 'Supabase sign-in required to upload an avatar.' },
      { status: 401 },
    );
  }
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: 'Supabase is not configured on this server.' },
      { status: 501 },
    );
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file uploaded (field name must be "file").' }, { status: 400 });
  }
  const ext = ALLOWED_TYPES[file.type];
  if (!ext) {
    return NextResponse.json(
      { error: 'Unsupported image type. Use PNG, JPEG, WebP or GIF.' },
      { status: 400 },
    );
  }
  if (file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json({ error: 'Image must be 2 MB or smaller.' }, { status: 400 });
  }

  const bucket = avatarBucket();
  const path = `${user.id}/${Date.now()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(path, buffer, { contentType: file.type, upsert: true });
  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  // Best-effort: keep profiles.avatar_url in sync (RLS allows own-row update).
  await supabase
    .from('profiles')
    .update({ avatar_url: data.publicUrl, updated_at: new Date().toISOString() })
    .eq('id', user.id);

  return NextResponse.json({ url: data.publicUrl });
}

/** DELETE /api/avatar — remove the current profile picture. */
export async function DELETE() {
  const user = await getSupabaseUser();
  if (!user) return NextResponse.json({ error: 'Not signed in.' }, { status: 401 });
  const supabase = await getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: 'Supabase not configured.' }, { status: 501 });

  const bucket = avatarBucket();
  const { data: files } = await supabase.storage.from(bucket).list(user.id);
  if (files?.length) {
    await supabase.storage
      .from(bucket)
      .remove(files.map((f) => `${user.id}/${f.name}`));
  }
  await supabase
    .from('profiles')
    .update({ avatar_url: null, updated_at: new Date().toISOString() })
    .eq('id', user.id);
  return NextResponse.json({ ok: true });
}