import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ดึงรายชื่อผู้ใช้ทั้งหมดในระบบ (วนลูปดึงทุกหน้า ไม่จำกัดแค่ 50 คน)
export async function GET() {
  try {
    let allUsers = [];
    let page = 1;
    const perPage = 1000;

    while (true) {
      const { data: { users }, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage
      });
      if (error) throw error;

      allUsers = allUsers.concat(users);

      // ถ้าข้อมูลที่ดึงมาน้อยกว่า perPage แสดงว่าดึงครบทุกหน้าแล้ว
      if (users.length < perPage) break;
      page++;
    }

    return NextResponse.json({ users: allUsers });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// ลบผู้ใช้ตาม ID
export async function DELETE(request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('id');
    if (!userId) return NextResponse.json({ error: 'Missing user ID' }, { status: 400 });

    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}