import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (error) throw error;
    return NextResponse.json({ users: data.users });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const { email, password, full_name, role } = await request.json();
    if (!email) return NextResponse.json({ error: 'กรุณาระบุอีเมล' }, { status: 400 });

    // ตรวจสอบว่ามีอีเมลนี้ในระบบอยู่แล้วหรือไม่
    const { data: listData } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const existingUser = listData?.users?.find(u => u.email?.toLowerCase() === email.trim().toLowerCase());

    if (existingUser) {
      // หากมีบัญชีอยู่แล้ว ให้อัปเดตสิทธิ์เป็น admin ทันที
      const { data, error } = await supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
        user_metadata: {
          ...existingUser.user_metadata,
          full_name: full_name?.trim() || existingUser.user_metadata?.full_name || "",
          role: role || 'admin',
        },
      });
      if (error) throw error;
      return NextResponse.json({ user: data.user, upgraded: true });
    }

    // หากยังไม่มีบัญชี ให้สร้างบัญชีใหม่พร้อมสิทธิ์ admin
    if (!password || password.length < 6) {
      return NextResponse.json({ error: 'กรุณากำหนดรหัสผ่านอย่างน้อย 6 ตัวอักษรสำหรับผู้ดูแลใหม่' }, { status: 400 });
    }

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim(),
      password,
      email_confirm: true,
      user_metadata: {
        full_name: full_name?.trim() || "",
        role: role || 'admin',
      },
    });

    if (error) throw error;
    return NextResponse.json({ user: data.user, created: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request) {
  try {
    const { id, full_name, student_year, student_room, role, password } = await request.json();
    if (!id) return NextResponse.json({ error: 'Missing user ID' }, { status: 400 });

    const { data: existing } = await supabaseAdmin.auth.admin.getUserById(id);
    const currentMeta = existing?.user?.user_metadata || {};

    const updatePayload = {
      user_metadata: {
        ...currentMeta,
        ...(full_name !== undefined && { full_name: full_name.trim() }),
        ...(student_year !== undefined && { student_year: student_year.trim() }),
        ...(student_room !== undefined && { student_room: student_room.trim() }),
        ...(role !== undefined && { role }),
      },
    };

    if (password && password.trim().length >= 6) {
      updatePayload.password = password.trim();
    }

    const { data, error } = await supabaseAdmin.auth.admin.updateUserById(id, updatePayload);
    if (error) throw error;
    return NextResponse.json({ user: data.user });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'Missing user ID' }, { status: 400 });

    const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}