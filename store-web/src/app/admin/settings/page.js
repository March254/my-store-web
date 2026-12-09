"use client";
import { useState, useEffect } from "react";
import { supabase } from "../../../lib/supabase";
import { useRouter } from "next/navigation";

export default function AdminSettingsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("products"); // products | stock_in | requests | users | admins | reports | history
  const [loading, setLoading] = useState(true);
  const [currentUserEmail, setCurrentUserEmail] = useState("");

  // 1. State จัดการอุปกรณ์ (หมวดหมู่ + ค้นหา)
  const [products, setProducts] = useState([]);
  const [productSearch, setProductSearch] = useState("");
  const [productCategoryFilter, setProductCategoryFilter] = useState("All");
  const [newProduct, setNewProduct] = useState({
    category: "",
    customCategory: "",
    name: "",
    stock: 1,
    image_url: ""
  });
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    category: "",
    customCategory: "",
    name: "",
    stock: 0,
    image_url: ""
  });

  // 1.5 State ระบบจัดการข้อมูลการรับเข้าอุปกรณ์ใหม่ (แยกจากประวัติการเบิก)
  const [stockInRecords, setStockInRecords] = useState([]);
  const [stockInSearch, setStockInSearch] = useState("");
  const [stockInMonthFilter, setStockInMonthFilter] = useState("");
  const [newStockIn, setNewStockIn] = useState({
    product_id: "",
    new_product_name: "",
    new_product_category: "",
    custom_new_category: "",
    quantity: 1,
    unit_price: "",
    supplier: "",
    reference_no: "",
    received_date: () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }),
    note: ""
  });
  const [editingStockInId, setEditingStockInId] = useState(null);
  const [editStockInForm, setEditStockInForm] = useState({
    product_name: "",
    category: "",
    quantity: 1,
    unit_price: 0,
    supplier: "",
    reference_no: "",
    received_date: "",
    note: ""
  });

  // 2. State จัดการรายชื่อผู้ใช้ + แก้ไขผู้ใช้
  const [usersList, setUsersList] = useState([]);
  const [userSearch, setUserSearch] = useState("");
  const [editingUserId, setEditingUserId] = useState(null);
  const [editUserForm, setEditUserForm] = useState({ full_name: "", student_year: "", student_room: "" });

  // 3. State จัดการผู้ดูแลระบบ (Admins)
  const [newAdminForm, setNewAdminForm] = useState({ email: "", full_name: "", password: "" });
  const [editingAdminId, setEditingAdminId] = useState(null);
  const [editAdminForm, setEditAdminForm] = useState({ full_name: "", password: "" });

  // 4. State จัดการรายการคำขอเบิก-คืน (Pending Requests)
  const [groupedRequests, setGroupedRequests] = useState({});
  const [editingReqAmounts, setEditingReqAmounts] = useState({});
  const [addItemToGroup, setAddItemToGroup] = useState({});

  // 5. State ค้นหาประวัติทั่วไป (ชื่อ + วัน/เดือน/ปี)
  const [logs, setLogs] = useState([]);
  const [logSearchText, setLogSearchText] = useState("");
  const [logSearchDate, setLogSearchDate] = useState("");

  // 6. State เช็กสต็อกย้อนหลังตาม วัน/เดือน/ปี
  const [stockCheckDate, setStockCheckDate] = useState(() => {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
  });
  const [stockCheckSearch, setStockCheckSearch] = useState("");

  // 7. State ประวัติการเบิก-จ่ายตามช่วงเวลา (เดือน/ปี) และชั้นเรียน/ห้องเรียน
  const [filterMonthYear, setFilterMonthYear] = useState(() => {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }).slice(0, 7);
  });
  const [filterYearLevel, setFilterYearLevel] = useState("");
  const [filterRoom, setFilterRoom] = useState("");
  const [filterClassSearch, setFilterClassSearch] = useState("");

  // อีเมลแอดมินหลัก
  const ADMIN_EMAILS = ["admin@email.com", "your-email@email.com"];

  const checkIsAdminUser = (u) => {
    if (!u) return false;
    return (
      ADMIN_EMAILS.map(e => e.toLowerCase()).includes((u.email || "").toLowerCase()) ||
      u.user_metadata?.role === "admin"
    );
  };

  useEffect(() => {
    const todayBkk = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
    setNewStockIn(prev => ({ ...prev, received_date: todayBkk }));

    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !checkIsAdminUser(user)) {
        router.push("/");
        return;
      }
      setCurrentUserEmail(user.email || "");
      await Promise.all([
        fetchProducts(),
        fetchStockInRecords(),
        fetchUsers(),
        fetchLogs(),
        fetchPendingRequests()
      ]);
      setLoading(false);
    };
    init();
  }, []);

  // --- รายการหมวดหมู่ที่มีอยู่ในระบบ ---
  const existingCategories = Array.from(
    new Set(products.map(p => (p.category || "").trim()).filter(Boolean))
  ).sort();

  // --- ฟังก์ชันจัดการอุปกรณ์ ---
  const fetchProducts = async () => {
    const { data } = await supabase.from("products").select("*").order("name");
    if (data) setProducts(data);
  };

const handleAddProduct = async (e) => {
    e.preventDefault();
    const trimmedName = newProduct.name.trim();
    if (!trimmedName) return alert("กรุณากรอกชื่ออุปกรณ์");

    const finalCategory =
      newProduct.category === "__OTHER__"
        ? newProduct.customCategory.trim()
        : newProduct.category.trim();

    if (!finalCategory) {
      return alert("กรุณาเลือกหมวดหมู่ หรือระบุหมวดหมู่อื่นๆ");
    }

    const addQty = parseInt(newProduct.stock) || 0;

    // ตรวจสอบชื่อซ้ำ (ไม่สนตัวพิมพ์เล็ก/ใหญ่ และตัดช่องว่างซ้ำ)
    const normalize = (str) => str.trim().replace(/\s+/g, " ").toLowerCase();
    const existingItem = products.find(
      (p) => normalize(p.name) === normalize(trimmedName)
    );

    if (existingItem) {
      const confirmMerge = confirm(
        `พบอุปกรณ์ชื่อ "${existingItem.name}" อยู่ในระบบแล้ว (หมวดหมู่: ${existingItem.category || "ทั่วไป"}, คงเหลือเดิม: ${existingItem.stock} ชิ้น)\n\nไม่สามารถเพิ่มชื่อซ้ำได้ ต้องการนำจำนวน ${addQty} ชิ้นไปบวกเพิ่มในรายการเดิมแทนหรือไม่?`
      );
      if (!confirmMerge) return;

      const updatePayload = {
        stock: existingItem.stock + addQty,
      };
      if (newProduct.image_url.trim()) {
        updatePayload.image_url = newProduct.image_url.trim();
      }

      const { error } = await supabase
        .from("products")
        .update(updatePayload)
        .eq("id", existingItem.id);

      if (error) return alert("อัปเดตจำนวนไม่สำเร็จ: " + error.message);

      setNewProduct({ category: "", customCategory: "", name: "", stock: 1, image_url: "" });
      await fetchProducts();
      return alert(`บวกเพิ่มสต็อกให้ "${existingItem.name}" เป็น ${existingItem.stock + addQty} ชิ้นเรียบร้อยแล้ว`);
    }

    const { error } = await supabase.from("products").insert([{
      name: trimmedName,
      category: finalCategory,
      stock: addQty,
      image_url: newProduct.image_url.trim() || null
    }]);
    if (error) return alert("เพิ่มไม่สำเร็จ: " + error.message);

    setNewProduct({ category: "", customCategory: "", name: "", stock: 1, image_url: "" });
    await fetchProducts();
    alert("เพิ่มอุปกรณ์เรียบร้อยแล้ว");
  };

  const startEditProduct = (item) => {
    const currentCat = (item.category || "").trim();
    const isKnown = existingCategories.includes(currentCat);
    setEditingId(item.id);
    setEditForm({
      category: isKnown ? currentCat : "__OTHER__",
      customCategory: isKnown ? "" : currentCat,
      name: item.name,
      stock: item.stock,
      image_url: item.image_url || ""
    });
  };

  const handleSaveEditProduct = async (id) => {
    if (!editForm.name.trim()) return alert("กรุณากรอกชื่ออุปกรณ์");

    const finalCategory =
      editForm.category === "__OTHER__"
        ? editForm.customCategory.trim()
        : editForm.category.trim();

    if (!finalCategory) {
      return alert("กรุณาเลือกหมวดหมู่ หรือระบุหมวดหมู่อื่นๆ");
    }

    const { error } = await supabase.from("products").update({
      name: editForm.name.trim(),
      category: finalCategory,
      stock: parseInt(editForm.stock) || 0,
      image_url: editForm.image_url.trim() || null
    }).eq("id", id);
    if (error) return alert("แก้ไขไม่สำเร็จ: " + error.message);
    setEditingId(null);
    fetchProducts();
  };

  const handleDeleteProduct = async (id, name) => {
    if (!confirm(`ยืนยันการลบอุปกรณ์ "${name}" ออกจากระบบถาวรหรือไม่?`)) return;
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) return alert("ลบไม่สำเร็จ: " + error.message);
    fetchProducts();
  };

  const filteredProductsList = products.filter(item => {
    const matchSearch =
      item.name.toLowerCase().includes(productSearch.toLowerCase()) ||
      (item.category || "").toLowerCase().includes(productSearch.toLowerCase());
    const matchCat =
      productCategoryFilter === "All" || (item.category || "ทั่วไป") === productCategoryFilter;
    return matchSearch && matchCat;
  });

  // --- ฟังก์ชันจัดการข้อมูลการรับเข้าอุปกรณ์ใหม่ (แยกจากประวัติการเบิก) ---
  const fetchStockInRecords = async () => {
    const { data, error } = await supabase
      .from("stock_in_records")
      .select("*")
      .order("received_date", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Fetch stock_in_records error:", error.message);
      return;
    }
    if (data) setStockInRecords(data);
  };

const handleAddStockIn = async (e) => {
    e.preventDefault();
    const qty = parseInt(newStockIn.quantity);
    if (isNaN(qty) || qty <= 0) return alert("กรุณาระบุจำนวนรับเข้าที่ถูกต้อง (มากกว่า 0)");

    let targetProductId = null;
    let targetProductName = "";
    let targetCategory = "ทั่วไป";

    const normalize = (str) => str.trim().replace(/\s+/g, " ").toLowerCase();

    if (newStockIn.product_id === "__NEW__") {
      const trimmedNewName = newStockIn.new_product_name.trim();
      if (!trimmedNewName) return alert("กรุณากรอกชื่ออุปกรณ์ใหม่");

      const duplicateProd = products.find(
        (p) => normalize(p.name) === normalize(trimmedNewName)
      );

      if (duplicateProd) {
        const confirmUseExisting = confirm(
          `พบอุปกรณ์ชื่อ "${duplicateProd.name}" มีอยู่ในคลังแล้ว (คงเหลือเดิม: ${duplicateProd.stock} ชิ้น)\n\nระบบไม่อนุญาตให้สร้างชื่อซ้ำ ต้องการบวกจำนวนรับเข้า ${qty} ชิ้นลงในรายการเดิมแทนหรือไม่?`
        );
        if (!confirmUseExisting) return;

        const { error: updateErr } = await supabase
          .from("products")
          .update({ stock: duplicateProd.stock + qty })
          .eq("id", duplicateProd.id);

        if (updateErr) return alert("อัปเดตสต็อกคลังไม่สำเร็จ: " + updateErr.message);
        targetProductId = duplicateProd.id;
        targetProductName = duplicateProd.name;
        targetCategory = duplicateProd.category || "ทั่วไป";
      } else {
        const finalCat =
          newStockIn.new_product_category === "__OTHER__"
            ? newStockIn.custom_new_category.trim()
            : newStockIn.new_product_category.trim();
        if (!finalCat) return alert("กรุณาเลือกหรือระบุหมวดหมู่ของอุปกรณ์ใหม่");

        const { data: insertedProd, error: prodErr } = await supabase
          .from("products")
          .insert([{
            name: trimmedNewName,
            category: finalCat,
            stock: qty,
            image_url: null
          }])
          .select()
          .single();

        if (prodErr) return alert("สร้างอุปกรณ์ใหม่ไม่สำเร็จ: " + prodErr.message);
        targetProductId = insertedProd.id;
        targetProductName = insertedProd.name;
        targetCategory = insertedProd.category;
      }
    } else {
      if (!newStockIn.product_id) return alert("กรุณาเลือกอุปกรณ์ที่รับเข้า");
      const existingProd = products.find(p => String(p.id) === String(newStockIn.product_id));
      if (!existingProd) return alert("ไม่พบข้อมูลอุปกรณ์ในระบบ");

      const { error: updateErr } = await supabase
        .from("products")
        .update({ stock: existingProd.stock + qty })
        .eq("id", existingProd.id);

      if (updateErr) return alert("อัปเดตสต็อกคลังไม่สำเร็จ: " + updateErr.message);
      targetProductId = existingProd.id;
      targetProductName = existingProd.name;
      targetCategory = existingProd.category || "ทั่วไป";
    }

    const { error: recErr } = await supabase.from("stock_in_records").insert([{
      product_id: targetProductId,
      product_name: targetProductName,
      category: targetCategory,
      quantity: qty,
      unit_price: parseFloat(newStockIn.unit_price) || 0,
      supplier: newStockIn.supplier.trim() || null,
      reference_no: newStockIn.reference_no.trim() || null,
      received_date: newStockIn.received_date,
      received_by: currentUserEmail,
      note: newStockIn.note.trim() || null
    }]);

    if (recErr) return alert("บันทึกข้อมูลรับเข้าไม่สำเร็จ: " + recErr.message);

    const todayBkk = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
    setNewStockIn({
      product_id: "",
      new_product_name: "",
      new_product_category: "",
      custom_new_category: "",
      quantity: 1,
      unit_price: "",
      supplier: "",
      reference_no: "",
      received_date: todayBkk,
      note: ""
    });

    await Promise.all([fetchStockInRecords(), fetchProducts()]);
    alert(`บันทึกการรับเข้า "${targetProductName}" จำนวน ${qty} ชิ้น เรียบร้อยแล้ว`);
  };

  const startEditStockIn = (rec) => {
    setEditingStockInId(rec.id);
    setEditStockInForm({
      product_name: rec.product_name || "",
      category: rec.category || "ทั่วไป",
      quantity: rec.quantity,
      unit_price: rec.unit_price || 0,
      supplier: rec.supplier || "",
      reference_no: rec.reference_no || "",
      received_date: rec.received_date || "",
      note: rec.note || ""
    });
  };

  const handleSaveEditStockIn = async (rec) => {
    const newQty = parseInt(editStockInForm.quantity);
    if (isNaN(newQty) || newQty <= 0) return alert("กรุณาระบุจำนวนรับเข้ามากกว่า 0");
    if (!editStockInForm.product_name.trim()) return alert("กรุณาระบุชื่ออุปกรณ์");

    const diffQty = newQty - rec.quantity;
    if (diffQty !== 0 && rec.product_id) {
      const targetProd = products.find(p => String(p.id) === String(rec.product_id));
      if (targetProd) {
        const adjustedStock = Math.max(0, targetProd.stock + diffQty);
        await supabase.from("products").update({ stock: adjustedStock }).eq("id", targetProd.id);
      }
    }

    const { error } = await supabase
      .from("stock_in_records")
      .update({
        product_name: editStockInForm.product_name.trim(),
        category: editStockInForm.category.trim() || "ทั่วไป",
        quantity: newQty,
        unit_price: parseFloat(editStockInForm.unit_price) || 0,
        supplier: editStockInForm.supplier.trim() || null,
        reference_no: editStockInForm.reference_no.trim() || null,
        received_date: editStockInForm.received_date,
        note: editStockInForm.note.trim() || null
      })
      .eq("id", rec.id);

    if (error) return alert("แก้ไขข้อมูลรับเข้าไม่สำเร็จ: " + error.message);

    setEditingStockInId(null);
    await Promise.all([fetchStockInRecords(), fetchProducts()]);
    alert("แก้ไขข้อมูลการรับเข้าเรียบร้อยแล้ว");
  };

  const handleDeleteStockIn = async (rec) => {
    if (!confirm(`ยืนยันการลบข้อมูลรับเข้า "${rec.product_name}" (${rec.quantity} ชิ้น) หรือไม่?\n(ระบบจะหักจำนวนนี้ออกจากสต็อกคลังปัจจุบันด้วย)`)) return;

    if (rec.product_id) {
      const targetProd = products.find(p => String(p.id) === String(rec.product_id));
      if (targetProd) {
        const adjustedStock = Math.max(0, targetProd.stock - rec.quantity);
        await supabase.from("products").update({ stock: adjustedStock }).eq("id", targetProd.id);
      }
    }

    const { error } = await supabase.from("stock_in_records").delete().eq("id", rec.id);
    if (error) return alert("ลบข้อมูลไม่สำเร็จ: " + error.message);

    await Promise.all([fetchStockInRecords(), fetchProducts()]);
    alert("ลบรายการรับเข้าเรียบร้อยแล้ว");
  };

  const filteredStockInRecords = stockInRecords.filter(rec => {
    const q = stockInSearch.toLowerCase();
    const matchText =
      !q ||
      (rec.product_name || "").toLowerCase().includes(q) ||
      (rec.category || "").toLowerCase().includes(q) ||
      (rec.supplier || "").toLowerCase().includes(q) ||
      (rec.reference_no || "").toLowerCase().includes(q) ||
      (rec.note || "").toLowerCase().includes(q);
    const matchMonth = !stockInMonthFilter || (rec.received_date || "").startsWith(stockInMonthFilter);
    return matchText && matchMonth;
  });

  const handleExportStockInCSV = () => {
    const headers = ["วันที่รับเข้า", "เลขที่เอกสาร", "หมวดหมู่", "ชื่ออุปกรณ์", "จำนวนที่รับเข้า", "ราคาต่อหน่วย", "ผู้จำหน่าย/แหล่งที่มา", "ผู้บันทึก", "หมายเหตุ"];
    const rows = filteredStockInRecords.map(rec => [
      `"${rec.received_date || "-"}"`,
      `"${(rec.reference_no || "-").replace(/"/g, '""')}"`,
      `"${(rec.category || "ทั่วไป").replace(/"/g, '""')}"`,
      `"${(rec.product_name || "").replace(/"/g, '""')}"`,
      rec.quantity,
      rec.unit_price || 0,
      `"${(rec.supplier || "-").replace(/"/g, '""')}"`,
      `"${(rec.received_by || "-").replace(/"/g, '""')}"`,
      `"${(rec.note || "-").replace(/"/g, '""')}"`
    ]);
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stock-in-records-${stockInMonthFilter || "all"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // --- ฟังก์ชันจัดการรายชื่อผู้ใช้ ---
  const fetchUsers = async () => {
    const res = await fetch("/api/admin/users");
    const data = await res.json();
    if (data.users) setUsersList(data.users);
  };

  const startEditUser = (u) => {
    setEditingUserId(u.id);
    setEditUserForm({
      full_name: u.user_metadata?.full_name || "",
      student_year: u.user_metadata?.student_year || "",
      student_room: u.user_metadata?.student_room || ""
    });
  };

  const handleSaveEditUser = async (userId) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: userId,
        ...editUserForm
      })
    });
    const data = await res.json();
    if (data.error) return alert("แก้ไขข้อมูลผู้ใช้ไม่สำเร็จ: " + data.error);
    setEditingUserId(null);
    fetchUsers();
    alert("บันทึกข้อมูลผู้ใช้เรียบร้อยแล้ว");
  };

  const handleDeleteUser = async (userId, email) => {
    if (!confirm(`ยืนยันการลบบัญชีผู้ใช้ "${email}" ออกจากระบบถาวรหรือไม่?`)) return;
    const res = await fetch(`/api/admin/users?id=${userId}`, { method: "DELETE" });
    const data = await res.json();
    if (data.error) return alert("ลบผู้ใช้ไม่สำเร็จ: " + data.error);
    fetchUsers();
    alert("ลบบัญชีผู้ใช้เรียบร้อยแล้ว");
  };

  // --- ฟังก์ชันจัดการผู้ดูแลระบบ (Admins) ---
  const adminUsersList = usersList.filter(u => checkIsAdminUser(u));
  const regularUsersList = usersList.filter(u => !checkIsAdminUser(u));

  const handleAddAdmin = async (e) => {
    e.preventDefault();
    if (!newAdminForm.email.trim()) return alert("กรุณากรอกอีเมลผู้ดูแล");

    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: newAdminForm.email.trim(),
        full_name: newAdminForm.full_name.trim(),
        password: newAdminForm.password,
        role: "admin"
      })
    });
    const data = await res.json();
    if (data.error) return alert("เพิ่มผู้ดูแลไม่สำเร็จ: " + data.error);

    setNewAdminForm({ email: "", full_name: "", password: "" });
    fetchUsers();
    alert(data.upgraded ? "อัปเกรดบัญชีที่มีอยู่เป็นผู้ดูแลระบบเรียบร้อยแล้ว!" : "สร้างบัญชีผู้ดูแลระบบใหม่เรียบร้อยแล้ว!");
  };

  const startEditAdmin = (u) => {
    setEditingAdminId(u.id);
    setEditAdminForm({
      full_name: u.user_metadata?.full_name || "",
      password: ""
    });
  };

  const handleSaveEditAdmin = async (adminId) => {
    if (editAdminForm.password && editAdminForm.password.trim().length < 6) {
      return alert("หากต้องการเปลี่ยนรหัสผ่าน ต้องกำหนดอย่างน้อย 6 ตัวอักษร");
    }

    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: adminId,
        full_name: editAdminForm.full_name,
        password: editAdminForm.password
      })
    });
    const data = await res.json();
    if (data.error) return alert("แก้ไขข้อมูลผู้ดูแลไม่สำเร็จ: " + data.error);
    setEditingAdminId(null);
    fetchUsers();
    alert("บันทึกข้อมูลผู้ดูแลเรียบร้อยแล้ว");
  };

  const handleDemoteAdmin = async (adminId, email) => {
    if (!confirm(`ต้องการปลดสิทธิ์ผู้ดูแลของ "${email}" ให้กลับเป็นนักศึกษา/ผู้ใช้งานทั่วไปหรือไม่?`)) return;
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: adminId,
        role: "user"
      })
    });
    const data = await res.json();
    if (data.error) return alert("ปลดสิทธิ์ไม่สำเร็จ: " + data.error);
    fetchUsers();
    alert("ปลดสิทธิ์ผู้ดูแลเรียบร้อยแล้ว");
  };

  // --- ฟังก์ชันจัดการรายการคำขอเบิก-คืน (Pending Requests) ---
  const fetchPendingRequests = async () => {
    const { data } = await supabase
      .from("borrow_requests")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: false });

    if (data) {
      const amountsMap = {};
      const groups = data.reduce((acc, item) => {
        amountsMap[item.id] = item.amount;
        const id = item.group_id || "no-group";
        if (!acc[id]) acc[id] = [];
        acc[id].push(item);
        return acc;
      }, {});
      setEditingReqAmounts(amountsMap);
      setGroupedRequests(groups);
    }
  };

  const handleUpdateRequestAmount = async (req) => {
    const newAmt = parseInt(editingReqAmounts[req.id]);
    if (isNaN(newAmt) || newAmt <= 0) {
      return alert("กรุณาระบุจำนวนที่ถูกต้อง (มากกว่า 0)");
    }

    if (req.type === "withdraw") {
      const product = products.find(p => String(p.id) === String(req.product_id));
      if (product && newAmt > product.stock) {
        return alert(`คลังมีสินค้าไม่เพียงพอ (คงเหลือในคลัง: ${product.stock} ชิ้น)`);
      }
    }

    const { error } = await supabase
      .from("borrow_requests")
      .update({ amount: newAmt })
      .eq("id", req.id);

    if (error) return alert("อัปเดตจำนวนไม่สำเร็จ: " + error.message);
    await fetchPendingRequests();
    alert(`อัปเดตจำนวน "${req.product_name}" เป็น ${newAmt} ชิ้นเรียบร้อยแล้ว`);
  };

  const handleDeleteRequestItem = async (reqId, productName) => {
    if (!confirm(`ต้องการลบรายการ "${productName}" ออกจากคำขอนี้หรือไม่?`)) return;
    const { error } = await supabase.from("borrow_requests").delete().eq("id", reqId);
    if (error) return alert("ลบรายการไม่สำเร็จ: " + error.message);
    fetchPendingRequests();
  };

  const handleAddItemToRequestGroup = async (groupId) => {
    const selection = addItemToGroup[groupId];
    if (!selection || !selection.product_id) {
      return alert("กรุณาเลือกอุปกรณ์ที่ต้องการเพิ่ม");
    }

    const amountToAdd = parseInt(selection.amount) || 1;
    if (amountToAdd <= 0) {
      return alert("กรุณาระบุจำนวนมากกว่า 0");
    }

    const groupItems = groupedRequests[groupId];
    if (!groupItems || groupItems.length === 0) return;

    const sampleReq = groupItems[0];
    const selectedProduct = products.find(p => String(p.id) === String(selection.product_id));
    if (!selectedProduct) return alert("ไม่พบข้อมูลอุปกรณ์");

    if (sampleReq.type === "withdraw" && amountToAdd > selectedProduct.stock) {
      return alert(`คลังมีสินค้าไม่เพียงพอ (คงเหลือในคลัง: ${selectedProduct.stock} ชิ้น)`);
    }

    const existingReq = groupItems.find(r => String(r.product_id) === String(selectedProduct.id));
    if (existingReq) {
      const updatedAmount = existingReq.amount + amountToAdd;
      if (sampleReq.type === "withdraw" && updatedAmount > selectedProduct.stock) {
        return alert(`จำนวนรวม (${updatedAmount} ชิ้น) เกินสต็อกคงเหลือ (${selectedProduct.stock} ชิ้น)`);
      }
      const { error } = await supabase
        .from("borrow_requests")
        .update({ amount: updatedAmount })
        .eq("id", existingReq.id);
      if (error) return alert("เพิ่มจำนวนไม่สำเร็จ: " + error.message);
    } else {
      const { error } = await supabase.from("borrow_requests").insert([{
        group_id: groupId === "no-group" ? null : groupId,
        product_id: selectedProduct.id,
        product_name: selectedProduct.name,
        amount: amountToAdd,
        borrower_name: sampleReq.borrower_name,
        type: sampleReq.type,
        return_date: sampleReq.return_date || null,
        status: "pending"
      }]);
      if (error) return alert("เพิ่มอุปกรณ์เข้าคำขอไม่สำเร็จ: " + error.message);
    }

    setAddItemToGroup(prev => ({ ...prev, [groupId]: { product_id: "", amount: 1 } }));
    await fetchPendingRequests();
    alert(`เพิ่ม "${selectedProduct.name}" เข้าในคำขอเรียบร้อยแล้ว`);
  };

  const handleDecideGroupFromSettings = async (groupId, decision) => {
    const requests = groupedRequests[groupId];
    if (!requests || requests.length === 0) return;

    try {
      for (const req of requests) {
        if (decision === "approved") {
          const item = products.find(p => String(p.id) === String(req.product_id));
          if (!item) continue;

          if (req.type === "withdraw" && req.amount > item.stock) {
            return alert(`ไม่สามารถอนุมัติได้: "${req.product_name}" คงเหลือไม่พอ (${item.stock} ชิ้น)`);
          }

          const newStock = req.type === "withdraw" ? item.stock - req.amount : item.stock + req.amount;
          await supabase.from("products").update({ stock: newStock }).eq("id", req.product_id);
          await supabase.from("transaction_logs").insert([{
            product_id: req.product_id,
            product_name: req.product_name,
            amount: req.amount,
            borrower_name: req.borrower_name,
            type: req.type,
            return_date: req.return_date || null
          }]);
        }
        await supabase.from("borrow_requests").update({ status: decision }).eq("id", req.id);
      }

      await Promise.all([fetchPendingRequests(), fetchProducts(), fetchLogs()]);
      alert(decision === "approved" ? "อนุมัติรายการเรียบร้อยแล้ว" : "ปฏิเสธคำขอเรียบร้อยแล้ว");
    } catch (e) {
      alert("เกิดข้อผิดพลาดในการบันทึกข้อมูล");
    }
  };

  // --- ฟังก์ชันดึงประวัติทั้งหมด ---
  const fetchLogs = async () => {
    const { data, error } = await supabase
      .from("transaction_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(5000);
    if (error) console.error("Fetch logs error:", error);
    if (data) setLogs(data);
  };

  // ตัวกรองรายชื่อผู้ใช้ทั่วไป
  const filteredUsers = regularUsersList.filter(u =>
    (u.email || "").toLowerCase().includes(userSearch.toLowerCase()) ||
    (u.user_metadata?.full_name || "").toLowerCase().includes(userSearch.toLowerCase())
  );

  // ตัวกรองประวัติทั่วไป
  const filteredLogs = logs.filter(log => {
    const matchText =
      (log.borrower_name || "").toLowerCase().includes(logSearchText.toLowerCase()) ||
      (log.product_name || "").toLowerCase().includes(logSearchText.toLowerCase());

    let matchDate = true;
    if (logSearchDate) {
      const logDateLocal = new Date(log.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
      matchDate = logDateLocal === logSearchDate;
    }
    return matchText && matchDate;
  });

  // --- ฟังก์ชันช่วยดึงชั้นปีและห้องเรียนจาก Log หรือ User Metadata ---
  const extractClassInfo = (log) => {
    let year = log.student_year || "";
    let room = log.student_room || "";

    const borrowerText = log.borrower_name || "";
    if (!year) {
      const yearMatch = borrowerText.match(/ชั้นปี\s*([^\s)]+)/);
      if (yearMatch) year = yearMatch[1];
    }
    if (!room) {
      const roomMatch = borrowerText.match(/ห้อง\s*([^\s)]+)/);
      if (roomMatch) room = roomMatch[1];
    }

    if (!year || !room) {
      const matchedUser = usersList.find(u =>
        u.email && borrowerText.toLowerCase().includes(u.email.toLowerCase())
      );
      if (matchedUser) {
        if (!year) year = matchedUser.user_metadata?.student_year || "";
        if (!room) room = matchedUser.user_metadata?.student_room || "";
      }
    }

    return { year, room };
  };

  // รายการชั้นปีและห้องเรียนทั้งหมดที่มีในประวัติ (สำหรับ Dropdown)
  const enrichedClassLogs = logs.map(log => {
    const { year, room } = extractClassInfo(log);
    const d = new Date(log.created_at);
    let monthYear = "";
    if (!isNaN(d.getTime())) {
      const bkkDate = d.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
      const [yStr, mStr] = bkkDate.split("-");
      let yNum = parseInt(yStr, 10);
      if (yNum > 2400) yNum -= 543;
      monthYear = `${yNum}-${mStr}`;
    }
    return { ...log, extractedYear: year, extractedRoom: room, monthYear };
  });

  const availableYearLevels = Array.from(new Set(enrichedClassLogs.map(l => l.extractedYear).filter(Boolean))).sort();
  const availableRooms = Array.from(new Set(enrichedClassLogs.map(l => l.extractedRoom).filter(Boolean))).sort();

  const filteredClassLogs = enrichedClassLogs.filter(log => {
    const matchMonth = !filterMonthYear || log.monthYear === filterMonthYear;
    const matchYear = !filterYearLevel || log.extractedYear === filterYearLevel;
    const matchRoom = !filterRoom || log.extractedRoom === filterRoom;
    const matchSearch =
      !filterClassSearch.trim() ||
      (log.product_name || "").toLowerCase().includes(filterClassSearch.toLowerCase()) ||
      (log.borrower_name || "").toLowerCase().includes(filterClassSearch.toLowerCase());
    return matchMonth && matchYear && matchRoom && matchSearch;
  });

  // Export CSV ประวัติตามเดือน/ปี และชั้นเรียน/ห้องเรียน
  const handleExportClassLogsCSV = () => {
    const headers = ["วัน/เวลา", "ชื่ออุปกรณ์", "จำนวน", "ประเภท", "ชั้นปี", "ห้องเรียน", "ผู้ทำรายการ"];
    const rows = filteredClassLogs.map(log => [
      `"${new Date(log.created_at).toLocaleString("th-TH")}"`,
      `"${(log.product_name || "").replace(/"/g, '""')}"`,
      log.amount,
      log.type === "withdraw" ? "เบิกของ" : log.type === "damaged" ? "ชำรุด" : "คืนของ",
      `"${log.extractedYear || "-"}"`,
      `"${log.extractedRoom || "-"}"`,
      `"${(log.borrower_name || "").replace(/"/g, '""')}"`
    ]);
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `class-report-${filterMonthYear || "all"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // --- คำนวณยอดอุปกรณ์ย้อนหลัง ณ สิ้นวันที่เลือก ---
  const stockSnapshotList = products
    .filter(item =>
      item.name.toLowerCase().includes(stockCheckSearch.toLowerCase()) ||
      (item.category || "").toLowerCase().includes(stockCheckSearch.toLowerCase())
    )
    .map(item => {
      let stockAtEndOfDate = item.stock;
      let withdrawnOnDate = 0;
      let returnedOnDate = 0;
      let damagedOnDate = 0;

      logs.forEach(log => {
        const isSameProduct =
          (log.product_id && String(log.product_id) === String(item.id)) ||
          log.product_name === item.name;
        if (!isSameProduct) return;

        const logDateLocal = new Date(log.created_at).toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

        if (stockCheckDate && logDateLocal > stockCheckDate) {
          if (log.type === "withdraw" || log.type === "damaged") {
            stockAtEndOfDate += log.amount;
          } else if (log.type === "return") {
            stockAtEndOfDate -= log.amount;
          }
        }

        if (stockCheckDate && logDateLocal === stockCheckDate) {
          if (log.type === "withdraw") withdrawnOnDate += log.amount;
          if (log.type === "return") returnedOnDate += log.amount;
          if (log.type === "damaged") damagedOnDate += log.amount;
        }
      });

      return {
        ...item,
        stockAtEndOfDate: Math.max(0, stockAtEndOfDate),
        withdrawnOnDate,
        returnedOnDate,
        damagedOnDate
      };
    });

  // ฟังก์ชัน Export CSV ยอดอุปกรณ์ตามวันที่เลือก
  const handleExportStockSnapshotCSV = () => {
    const headers = ["ชื่ออุปกรณ์", "หมวดหมู่", `คงเหลือ ณ วันที่ ${stockCheckDate}`, "เบิกออกในวันนั้น", "รับคืนในวันนั้น", "ชำรุดในวันนั้น", "คงเหลือปัจจุบัน"];
    const rows = stockSnapshotList.map(item => [
      `"${item.name.replace(/"/g, '""')}"`,
      `"${(item.category || "ทั่วไป").replace(/"/g, '""')}"`,
      item.stockAtEndOfDate,
      item.withdrawnOnDate,
      item.returnedOnDate,
      item.damagedOnDate,
      item.stock
    ]);
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `stock-report-${stockCheckDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center font-black text-blue-600">LOADING SYSTEM MANAGEMENT...</div>;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 lg:p-10 font-sans text-slate-900">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-8 bg-white p-6 rounded-[2rem] shadow-sm border border-slate-100">
          <div>
            <h1 className="text-2xl font-black uppercase tracking-tighter">
              System <span className="text-blue-600">Management</span>
            </h1>
            <p className="text-xs font-bold text-slate-400">จัดการอุปกรณ์ รับเข้าอุปกรณ์ใหม่ คำขอเบิก ผู้ดูแลระบบ และรายงานต่างๆ</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => router.push("/admin/damaged")}
              className="bg-red-600 hover:bg-red-700 text-white px-5 py-3 rounded-xl text-xs font-black uppercase shadow-md active:scale-95 transition-all flex items-center gap-1.5"
            >
              <span>⚠️ แจ้งอุปกรณ์ชำรุด</span>
            </button>
            <button
              onClick={() => router.push("/")}
              className="bg-slate-900 hover:bg-slate-800 text-white px-6 py-3 rounded-xl text-xs font-black uppercase shadow-md active:scale-95 transition-all"
            >
              ← กลับหน้าหลัก
            </button>
          </div>
        </div>

        {/* Navigation Tabs (7 แท็บ เรียงตามลำดับที่กำหนด) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 bg-white p-1.5 rounded-2xl border border-slate-200 mb-8 shadow-sm gap-1.5">
          {/* 1. ข้อมูลอุปกรณ์ */}
          <button
            onClick={() => setActiveTab("products")}
            className={`py-3 px-2 rounded-xl font-black text-[11px] uppercase transition-all ${
              activeTab === "products" ? "bg-blue-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"
            }`}
          >
            📦 ข้อมูลอุปกรณ์ ({products.length})
          </button>
          {/* 2. ข้อมูลการรับเข้าอุปกรณ์ใหม่ */}
          <button
            onClick={() => setActiveTab("stock_in")}
            className={`py-3 px-2 rounded-xl font-black text-[11px] uppercase transition-all ${
              activeTab === "stock_in" ? "bg-emerald-600 text-white shadow-md" : "text-emerald-700 hover:bg-emerald-50"
            }`}
          >
            📥 ข้อมูลการรับเข้าอุปกรณ์ใหม่ ({stockInRecords.length})
          </button>
          {/* 3. คำขอเบิก */}
          <button
            onClick={() => setActiveTab("requests")}
            className={`py-3 px-2 rounded-xl font-black text-[11px] uppercase transition-all ${
              activeTab === "requests" ? "bg-blue-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"
            }`}
          >
            📝 คำขอเบิก ({Object.keys(groupedRequests).length})
          </button>
          {/* 4. ผู้ใช้งาน */}
          <button
            onClick={() => setActiveTab("users")}
            className={`py-3 px-2 rounded-xl font-black text-[11px] uppercase transition-all ${
              activeTab === "users" ? "bg-blue-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"
            }`}
          >
            👥 ผู้ใช้งาน ({regularUsersList.length})
          </button>
          {/* 5. ผู้ดูแลระบบ */}
          <button
            onClick={() => setActiveTab("admins")}
            className={`py-3 px-2 rounded-xl font-black text-[11px] uppercase transition-all ${
              activeTab === "admins" ? "bg-indigo-600 text-white shadow-md" : "text-indigo-600 hover:bg-indigo-50"
            }`}
          >
            🛡️ ผู้ดูแลระบบ ({adminUsersList.length})
          </button>
          {/* 6. ระบบจัดการรายงาน (รวมยอดตามวันที่ + ตามห้อง/เดือน) */}
          <button
            onClick={() => setActiveTab("reports")}
            className={`py-3 px-2 rounded-xl font-black text-[11px] uppercase transition-all ${
              activeTab === "reports" ? "bg-blue-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"
            }`}
          >
            📊 ระบบจัดการรายงาน
          </button>
          {/* 7. ประวัติเบิก-คืน */}
          <button
            onClick={() => setActiveTab("history")}
            className={`py-3 px-2 rounded-xl font-black text-[11px] uppercase transition-all ${
              activeTab === "history" ? "bg-blue-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"
            }`}
          >
            📅 ประวัติเบิก-คืน
          </button>
        </div>

        {/* ==================== TAB 1: ข้อมูลอุปกรณ์ ==================== */}
        {activeTab === "products" && (
          <div className="space-y-8">
            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm overflow-hidden">
              <div className="p-6 border-b border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <h2 className="text-sm font-black uppercase text-slate-800">รายการอุปกรณ์ทั้งหมด (แก้ไข / ลบ)</h2>
                  <p className="text-[11px] font-bold text-slate-400">แสดง {filteredProductsList.length} จากทั้งหมด {products.length} รายการ</p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                  <select
                    value={productCategoryFilter}
                    onChange={(e) => setProductCategoryFilter(e.target.value)}
                    className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                  >
                    <option value="All">ทุกหมวดหมู่</option>
                    {existingCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  <input
                    type="text"
                    placeholder="🔍 ค้นหาชื่ออุปกรณ์ หรือ หมวดหมู่..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="w-full sm:w-64 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredProductsList.map((item) => (
                  <div key={item.id} className="p-4 flex flex-col md:flex-row items-center justify-between gap-4 hover:bg-slate-50/70">
                    {editingId === item.id ? (
                      <div className="w-full grid grid-cols-1 md:grid-cols-5 gap-2 items-start bg-blue-50/40 p-3 rounded-2xl border border-blue-200">
                        <div className="flex flex-col gap-1.5">
                          <select
                            value={editForm.category}
                            onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                            className="p-2.5 bg-white border rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                          >
                            {existingCategories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat}
                              </option>
                            ))}
                            <option value="__OTHER__">+ อื่นๆ (พิมพ์เพิ่มเอง)</option>
                          </select>

                          {editForm.category === "__OTHER__" && (
                            <input
                              type="text"
                              placeholder="ระบุหมวดหมู่ใหม่..."
                              value={editForm.customCategory}
                              onChange={(e) => setEditForm({ ...editForm, customCategory: e.target.value })}
                              className="p-2 bg-white border border-blue-300 rounded-xl text-xs font-bold outline-none"
                            />
                          )}
                        </div>

                        <input
                          type="text"
                          value={editForm.name}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                          className="p-2.5 bg-white border rounded-xl text-xs font-bold"
                          placeholder="ชื่ออุปกรณ์"
                        />

                        <input
                          type="number"
                          value={editForm.stock}
                          onChange={(e) => setEditForm({ ...editForm, stock: e.target.value })}
                          className="p-2.5 bg-white border rounded-xl text-xs font-bold"
                          placeholder="สต็อก"
                        />

                        <input
                          type="text"
                          value={editForm.image_url}
                          onChange={(e) => setEditForm({ ...editForm, image_url: e.target.value })}
                          className="p-2.5 bg-white border rounded-xl text-xs font-bold"
                          placeholder="URL รูปภาพ"
                        />

                        <div className="flex gap-2 justify-end pt-0.5">
                          <button
                            onClick={() => handleSaveEditProduct(item.id)}
                            className="bg-blue-600 text-white px-4 py-2 rounded-xl text-[10px] font-black"
                          >
                            บันทึก
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-[10px] font-black"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-4 min-w-0 flex-1">
                          <div className="w-12 h-12 rounded-xl bg-slate-100 border overflow-hidden flex-shrink-0 flex items-center justify-center">
                            {item.image_url ? (
                              <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                            ) : (
                              <span className="text-[9px] font-bold text-slate-400">No Img</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="bg-blue-50 text-blue-700 text-[10px] font-black px-2.5 py-0.5 rounded-md">
                                {item.category || "ทั่วไป"}
                              </span>
                              <p className="font-black text-sm text-slate-800 uppercase truncate">{item.name}</p>
                            </div>
                            <p className="text-[10px] font-bold text-slate-400 mt-1">
                              คงเหลือในคลัง: <span className="text-slate-900 font-black">{item.stock} ชิ้น</span>
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2 flex-shrink-0">
                          <button
                            onClick={() => startEditProduct(item)}
                            className="bg-amber-100 text-amber-700 px-4 py-2 rounded-xl text-[10px] font-black hover:bg-amber-200 transition-all"
                          >
                            แก้ไข
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(item.id, item.name)}
                            className="bg-red-100 text-red-600 px-4 py-2 rounded-xl text-[10px] font-black hover:bg-red-200 transition-all"
                          >
                            ลบออก
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
                {filteredProductsList.length === 0 && (
                  <p className="text-center text-slate-400 font-bold py-10 text-xs uppercase">ไม่พบอุปกรณ์ที่ค้นหา</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: ข้อมูลการรับเข้าอุปกรณ์ใหม่ ==================== */}
        {activeTab === "stock_in" && (
          <div className="space-y-8">
            {/* ฟอร์มเพิ่มอุปกรณ์ใหม่เข้าระบบ (ย้ายมาจากแท็บข้อมูลอุปกรณ์) */}
            <form onSubmit={handleAddProduct} className="bg-white p-6 rounded-[2rem] border border-blue-100 shadow-sm">
              <h2 className="text-sm font-black uppercase text-blue-600 mb-4">+ เพิ่มอุปกรณ์ใหม่เข้าระบบ</h2>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div className="flex flex-col gap-2">
                  <select
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                    className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                    required
                  >
                    <option value="">-- เลือกหมวดหมู่ * --</option>
                    {existingCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__OTHER__">+ อื่นๆ (พิมพ์เพิ่มเอง)</option>
                  </select>

                  {newProduct.category === "__OTHER__" && (
                    <input
                      type="text"
                      placeholder="ระบุชื่อหมวดหมู่ใหม่ *"
                      value={newProduct.customCategory}
                      onChange={(e) => setNewProduct({ ...newProduct, customCategory: e.target.value })}
                      className="p-3 bg-blue-50/60 border border-blue-300 rounded-xl text-xs font-bold outline-none focus:border-blue-600"
                      required
                    />
                  )}
                </div>

                <input
                  type="text"
                  placeholder="ชื่ออุปกรณ์ *"
                  value={newProduct.name}
                  onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500 h-fit"
                  required
                />

                <input
                  type="number"
                  min="0"
                  placeholder="จำนวนสต็อก"
                  value={newProduct.stock}
                  onChange={(e) => setNewProduct({ ...newProduct, stock: e.target.value })}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500 h-fit"
                />

                <input
                  type="text"
                  placeholder="ลิงก์รูปภาพ URL (ถ้ามี)"
                  value={newProduct.image_url}
                  onChange={(e) => setNewProduct({ ...newProduct, image_url: e.target.value })}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500 h-fit"
                />
              </div>
              <button
                type="submit"
                className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl text-xs font-black uppercase shadow-md active:scale-95 transition-all"
              >
                บันทึกเพิ่มอุปกรณ์
              </button>
            </form>

            {/* ฟอร์มบันทึกข้อมูลการรับเข้า */}
            <form onSubmit={handleAddStockIn} className="bg-white p-6 rounded-[2rem] border border-emerald-100 shadow-sm">
              <div className="mb-4">
                <h2 className="text-sm font-black uppercase text-emerald-700">+ บันทึกข้อมูลการรับเข้าอุปกรณ์ใหม่ (Stock In)</h2>
                <p className="text-[11px] font-bold text-slate-400">
                  ข้อมูลส่วนนี้จัดเก็บแยกจากประวัติการเบิก-คืน และจะอัปเดตยอดสต็อกคงเหลือในคลังให้อัตโนมัติ
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-3">
                {/* เลือกอุปกรณ์ */}
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">อุปกรณ์ที่รับเข้า *</label>
                  <select
                    value={newStockIn.product_id}
                    onChange={(e) => setNewStockIn({ ...newStockIn, product_id: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                    required
                  >
                    <option value="">-- เลือกอุปกรณ์ในคลัง หรือเพิ่มรายการใหม่ --</option>
                    <option value="__NEW__">✨ + เพิ่มอุปกรณ์ชิ้นใหม่เข้าคลัง</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.category || "ทั่วไป"}] {p.name} (คงเหลือเดิม: {p.stock} ชิ้น)
                      </option>
                    ))}
                  </select>
                </div>

                {/* จำนวนที่รับเข้า */}
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">จำนวนที่รับเข้า (ชิ้น) *</label>
                  <input
                    type="number"
                    min="1"
                    value={newStockIn.quantity}
                    onChange={(e) => setNewStockIn({ ...newStockIn, quantity: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-black text-emerald-700 outline-none focus:border-emerald-500"
                    required
                  />
                </div>

                {/* วันที่รับเข้า */}
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">วันที่รับเข้า *</label>
                  <input
                    type="date"
                    value={newStockIn.received_date}
                    onChange={(e) => setNewStockIn({ ...newStockIn, received_date: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* กรณีเลือกเพิ่มอุปกรณ์ชิ้นใหม่ */}
              {newStockIn.product_id === "__NEW__" && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 mb-3 bg-emerald-50/60 rounded-2xl border border-emerald-200">
                  <div>
                    <label className="block text-[10px] font-black text-emerald-800 uppercase mb-1">หมวดหมู่อุปกรณ์ใหม่ *</label>
                    <select
                      value={newStockIn.new_product_category}
                      onChange={(e) => setNewStockIn({ ...newStockIn, new_product_category: e.target.value })}
                      className="w-full p-2.5 bg-white border border-emerald-200 rounded-xl text-xs font-bold outline-none"
                      required
                    >
                      <option value="">-- เลือกหมวดหมู่ --</option>
                      {existingCategories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                      <option value="__OTHER__">+ อื่นๆ (ระบุเอง)</option>
                    </select>
                  </div>

                  {newStockIn.new_product_category === "__OTHER__" && (
                    <div>
                      <label className="block text-[10px] font-black text-emerald-800 uppercase mb-1">ระบุหมวดหมู่ใหม่ *</label>
                      <input
                        type="text"
                        placeholder="ชื่อหมวดหมู่..."
                        value={newStockIn.custom_new_category}
                        onChange={(e) => setNewStockIn({ ...newStockIn, custom_new_category: e.target.value })}
                        className="w-full p-2.5 bg-white border border-emerald-300 rounded-xl text-xs font-bold outline-none"
                        required
                      />
                    </div>
                  )}

                  <div className={newStockIn.new_product_category === "__OTHER__" ? "" : "md:col-span-2"}>
                    <label className="block text-[10px] font-black text-emerald-800 uppercase mb-1">ชื่ออุปกรณ์ใหม่ *</label>
                    <input
                      type="text"
                      placeholder="กรอกชื่ออุปกรณ์ใหม่..."
                      value={newStockIn.new_product_name}
                      onChange={(e) => setNewStockIn({ ...newStockIn, new_product_name: e.target.value })}
                      className="w-full p-2.5 bg-white border border-emerald-200 rounded-xl text-xs font-bold outline-none"
                      required
                    />
                  </div>
                </div>
              )}

              {/* ข้อมูลเอกสาร ผู้จำหน่าย ราคา และหมายเหตุ */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">เลขที่ใบส่งของ / เอกสารอ้างอิง</label>
                  <input
                    type="text"
                    placeholder="เช่น PO-2026-001"
                    value={newStockIn.reference_no}
                    onChange={(e) => setNewStockIn({ ...newStockIn, reference_no: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">ผู้จำหน่าย / แหล่งที่มา</label>
                  <input
                    type="text"
                    placeholder="ชื่อร้านค้า / บริษัท / โครงการ"
                    value={newStockIn.supplier}
                    onChange={(e) => setNewStockIn({ ...newStockIn, supplier: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">ราคาต่อหน่วย (บาท)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={newStockIn.unit_price}
                    onChange={(e) => setNewStockIn({ ...newStockIn, unit_price: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">หมายเหตุ</label>
                  <input
                    type="text"
                    placeholder="รายละเอียดเพิ่มเติม..."
                    value={newStockIn.note}
                    onChange={(e) => setNewStockIn({ ...newStockIn, note: e.target.value })}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="mt-4 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-xl text-xs font-black uppercase shadow-md active:scale-95 transition-all"
              >
                + บันทึกการรับเข้าอุปกรณ์
              </button>
            </form>

            {/* ตารางสืบค้น แก้ไข และลบข้อมูลการรับเข้า */}
            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h2 className="text-sm font-black uppercase text-slate-800">รายการประวัติการรับเข้าอุปกรณ์ใหม่ (สืบค้น / แก้ไข / ลบ)</h2>
                  <p className="text-[11px] font-bold text-slate-400">พบทั้งหมด {filteredStockInRecords.length} รายการ (แยกจากประวัติการเบิก)</p>
                </div>
                <button
                  onClick={handleExportStockInCSV}
                  className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase shadow-sm hover:bg-emerald-700 active:scale-95 transition-all"
                >
                  📥 Export CSV รับเข้า
                </button>
              </div>

              {/* ช่องสืบค้น */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6 bg-slate-50 p-4 rounded-2xl border border-slate-200/70">
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">🔍 สืบค้นข้อมูลการรับเข้า</label>
                  <input
                    type="text"
                    placeholder="พิมพ์ชื่ออุปกรณ์, หมวดหมู่, เลขที่ใบส่งของ หรือชื่อร้านค้า..."
                    value={stockInSearch}
                    onChange={(e) => setStockInSearch(e.target.value)}
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">🗓️ กรองตามเดือน / ปี</label>
                  <div className="flex gap-2">
                    <input
                      type="month"
                      value={stockInMonthFilter}
                      onChange={(e) => setStockInMonthFilter(e.target.value)}
                      className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-emerald-500"
                    />
                    {stockInMonthFilter && (
                      <button
                        onClick={() => setStockInMonthFilter("")}
                        className="px-3 bg-slate-200 text-slate-700 rounded-xl text-xs font-black"
                        title="ดูทุกเดือน"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {filteredStockInRecords.map((rec) => (
                  <div key={rec.id} className="p-4 rounded-2xl border border-slate-200/80 hover:bg-slate-50/70">
                    {editingStockInId === rec.id ? (
                      <div className="space-y-3 bg-emerald-50/40 p-4 rounded-2xl border border-emerald-200">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">ชื่ออุปกรณ์</label>
                            <input
                              type="text"
                              value={editStockInForm.product_name}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, product_name: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">หมวดหมู่</label>
                            <input
                              type="text"
                              value={editStockInForm.category}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, category: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">จำนวนที่รับเข้า</label>
                            <input
                              type="number"
                              min="1"
                              value={editStockInForm.quantity}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, quantity: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-black text-emerald-700"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">วันที่รับเข้า</label>
                            <input
                              type="date"
                              value={editStockInForm.received_date}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, received_date: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">เลขที่เอกสาร</label>
                            <input
                              type="text"
                              value={editStockInForm.reference_no}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, reference_no: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">ผู้จำหน่าย</label>
                            <input
                              type="text"
                              value={editStockInForm.supplier}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, supplier: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">ราคาต่อหน่วย (บาท)</label>
                            <input
                              type="number"
                              step="0.01"
                              value={editStockInForm.unit_price}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, unit_price: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-bold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] font-black text-slate-500 uppercase mb-1">หมายเหตุ</label>
                            <input
                              type="text"
                              value={editStockInForm.note}
                              onChange={(e) => setEditStockInForm({ ...editStockInForm, note: e.target.value })}
                              className="w-full p-2.5 bg-white border rounded-xl text-xs font-bold"
                            />
                          </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-1">
                          <button
                            onClick={() => handleSaveEditStockIn(rec)}
                            className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-[10px] font-black shadow-sm"
                          >
                            บันทึกการแก้ไข
                          </button>
                          <button
                            onClick={() => setEditingStockInId(null)}
                            className="bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-[10px] font-black"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2.5 py-0.5 rounded-md">
                              +{rec.quantity} ชิ้น
                            </span>
                            <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-md">
                              {rec.category || "ทั่วไป"}
                            </span>
                            <h3 className="font-black text-sm text-slate-800 uppercase">{rec.product_name}</h3>
                            {rec.reference_no && (
                              <span className="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
                                เอกสาร: {rec.reference_no}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-bold text-slate-500">
                            <span>📅 วันที่รับเข้า: <strong className="text-slate-700">{rec.received_date}</strong></span>
                            {rec.supplier && <span>🏢 ผู้จำหน่าย: <strong className="text-slate-700">{rec.supplier}</strong></span>}
                            {Number(rec.unit_price) > 0 && (
                              <span>💰 ราคา/หน่วย: <strong className="text-slate-700">{Number(rec.unit_price).toLocaleString()} บาท</strong></span>
                            )}
                            {rec.received_by && <span>👤 ผู้บันทึก: {rec.received_by}</span>}
                          </div>

                          {rec.note && (
                            <p className="text-[11px] font-bold text-slate-400">📝 หมายเหตุ: {rec.note}</p>
                          )}
                        </div>

                        <div className="flex gap-2 flex-shrink-0">
                          <button
                            onClick={() => startEditStockIn(rec)}
                            className="bg-amber-100 text-amber-700 px-3.5 py-2 rounded-xl text-[10px] font-black hover:bg-amber-200 transition-all"
                          >
                            แก้ไข
                          </button>
                          <button
                            onClick={() => handleDeleteStockIn(rec)}
                            className="bg-red-100 text-red-600 px-3.5 py-2 rounded-xl text-[10px] font-black hover:bg-red-200 transition-all"
                          >
                            ลบออก
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {filteredStockInRecords.length === 0 && (
                  <p className="text-center text-slate-400 font-bold py-10 text-xs uppercase">
                    ไม่พบข้อมูลการรับเข้าอุปกรณ์ใหม่ตามเงื่อนไขที่ค้นหา
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: คำขอเบิก ==================== */}
        {activeTab === "requests" && (
          <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
            <div className="mb-6">
              <h2 className="text-sm font-black uppercase text-slate-800">จัดการรายการคำขอที่รออนุมัติ (เพิ่มรายการ / แก้ไขจำนวนชิ้น / ลบ / อนุมัติ)</h2>
              <p className="text-[11px] font-bold text-slate-400">หากนักศึกษาขอเบิกจำนวนผิดหรือลืมเบิกชิ้นอื่น แอดมินสามารถแก้ไขหรือเพิ่มรายการเข้าคำขอได้ทันที</p>
            </div>

            {Object.keys(groupedRequests).length === 0 ? (
              <p className="text-center text-slate-400 font-bold py-12 text-xs uppercase">ไม่มีรายการคำขอที่รออนุมัติในขณะนี้</p>
            ) : (
              <div className="space-y-6">
                {Object.entries(groupedRequests).map(([groupId, items]) => {
                  const isReturn = items[0]?.type === "return";
                  return (
                    <div key={groupId} className={`p-6 rounded-3xl border-2 ${isReturn ? "border-emerald-100 bg-emerald-50/20" : "border-blue-100 bg-blue-50/20"}`}>
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-slate-200/70">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="font-black text-base text-slate-800 uppercase">Order #{groupId.slice(-5)}</h3>
                            <span className={`text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase ${isReturn ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                              {isReturn ? "คำขอคืนของ" : "คำขอเบิกของ"}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-600 mt-1">ผู้ทำรายการ: {items[0].borrower_name}</p>
                          {items[0].return_date && (
                            <p className="text-[10px] font-bold text-amber-600 mt-0.5">
                              📅 กำหนดคืน: {new Date(items[0].return_date).toLocaleString("th-TH", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                            </p>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleDecideGroupFromSettings(groupId, "approved")}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-[10px] font-black uppercase shadow-sm active:scale-95 transition-all"
                          >
                            ✓ อนุมัติคำขอ
                          </button>
                          <button
                            onClick={() => handleDecideGroupFromSettings(groupId, "rejected")}
                            className="bg-white hover:bg-red-50 text-red-600 border border-red-200 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase active:scale-95 transition-all"
                          >
                            ✕ ปฏิเสธ
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 space-y-2.5">
                        {items.map((req) => {
                          const productInfo = products.find(p => String(p.id) === String(req.product_id));
                          const currentInputAmt = editingReqAmounts[req.id] ?? req.amount;
                          const isChanged = parseInt(currentInputAmt) !== req.amount;

                          return (
                            <div key={req.id} className="bg-white p-3.5 rounded-2xl border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div>
                                <p className="font-black text-sm text-slate-800 uppercase">{req.product_name}</p>
                                <p className="text-[10px] font-bold text-slate-400">
                                  สต็อกคงเหลือในคลังปัจจุบัน: <span className="text-blue-600 font-black">{productInfo?.stock ?? "-"} ชิ้น</span>
                                </p>
                              </div>

                              <div className="flex items-center gap-2">
                                <label className="text-[10px] font-black text-slate-500 uppercase">จำนวน:</label>
                                <input
                                  type="number"
                                  min="1"
                                  value={currentInputAmt}
                                  onChange={(e) => setEditingReqAmounts(prev => ({ ...prev, [req.id]: e.target.value }))}
                                  className="w-16 p-2 text-center font-black text-xs border border-blue-200 rounded-xl text-blue-700 outline-none focus:ring-2 focus:ring-blue-400"
                                />
                                <span className="text-xs font-bold text-slate-500">ชิ้น</span>

                                {isChanged && (
                                  <button
                                    onClick={() => handleUpdateRequestAmount(req)}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 rounded-xl text-[10px] font-black shadow-sm transition-all"
                                  >
                                    บันทึกจำนวน
                                  </button>
                                )}

                                <button
                                  onClick={() => handleDeleteRequestItem(req.id, req.product_name)}
                                  className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-2 rounded-xl text-[10px] font-black transition-all"
                                >
                                  ลบ
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <select
                          value={addItemToGroup[groupId]?.product_id || ""}
                          onChange={(e) =>
                            setAddItemToGroup(prev => ({
                              ...prev,
                              [groupId]: {
                                product_id: e.target.value,
                                amount: prev[groupId]?.amount || 1
                              }
                            }))
                          }
                          className="flex-1 p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        >
                          <option value="">+ เลือกอุปกรณ์เพิ่มเติมเข้าคำขอนี้...</option>
                          {products
                            .filter(p => isReturn || p.stock > 0)
                            .map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} (คงเหลือ: {p.stock} ชิ้น)
                              </option>
                            ))}
                        </select>

                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min="1"
                            value={addItemToGroup[groupId]?.amount ?? 1}
                            onChange={(e) =>
                              setAddItemToGroup(prev => ({
                                ...prev,
                                [groupId]: {
                                  product_id: prev[groupId]?.product_id || "",
                                  amount: e.target.value
                                }
                              }))
                            }
                            className="w-16 p-2.5 bg-white border border-slate-200 rounded-xl text-center text-xs font-black outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddItemToRequestGroup(groupId)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase shadow-sm active:scale-95 transition-all whitespace-nowrap"
                          >
                            + เพิ่มรายการ
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 4: ผู้ใช้งาน ==================== */}
        {activeTab === "users" && (
          <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-6">
              <h2 className="text-sm font-black uppercase text-slate-800">รายชื่อนักเรียน / อาจารย์ (แก้ไขข้อมูล / ลบ)</h2>
              <input
                type="text"
                placeholder="ค้นหาชื่อ หรือ อีเมลผู้ใช้..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                className="w-full sm:w-72 p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
              />
            </div>

            <div className="divide-y divide-slate-100">
              {filteredUsers.map((u) => {
                const userFullName = u.user_metadata?.full_name;
                const userYear = u.user_metadata?.student_year;
                const userRoom = u.user_metadata?.student_room;

                return (
                  <div key={u.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    {editingUserId === u.id ? (
                      <div className="w-full grid grid-cols-1 md:grid-cols-4 gap-2 items-center bg-slate-50 p-3 rounded-2xl border border-blue-200">
                        <input
                          type="text"
                          placeholder="ชื่อ-นามสกุล"
                          value={editUserForm.full_name}
                          onChange={(e) => setEditUserForm({ ...editUserForm, full_name: e.target.value })}
                          className="p-2.5 bg-white border rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          placeholder="ชั้นปี (เช่น 3)"
                          value={editUserForm.student_year}
                          onChange={(e) => setEditUserForm({ ...editUserForm, student_year: e.target.value })}
                          className="p-2.5 bg-white border rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        />
                        <input
                          type="text"
                          placeholder="ห้องเรียน (เช่น 402)"
                          value={editUserForm.student_room}
                          onChange={(e) => setEditUserForm({ ...editUserForm, student_room: e.target.value })}
                          className="p-2.5 bg-white border rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                        />
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => handleSaveEditUser(u.id)}
                            className="bg-blue-600 text-white px-4 py-2 rounded-xl text-[10px] font-black shadow-sm"
                          >
                            บันทึก
                          </button>
                          <button
                            onClick={() => setEditingUserId(null)}
                            className="bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-[10px] font-black"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-black text-sm text-slate-800">
                              {userFullName ? (
                                <span>👤 {userFullName}</span>
                              ) : (
                                <span className="text-slate-400 italic font-bold">ยังไม่ระบุชื่อ-นามสกุล</span>
                              )}
                            </p>
                            {(userYear || userRoom) && (
                              <span className="bg-slate-100 text-slate-600 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                {userYear ? `ชั้นปี ${userYear}` : ""} {userRoom ? `ห้อง ${userRoom}` : ""}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-blue-600 mt-0.5">{u.email}</p>
                          <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                            สร้างเมื่อ: {new Date(u.created_at).toLocaleDateString("th-TH")}
                          </p>
                        </div>

                        <div className="flex gap-2 flex-shrink-0">
                          <button
                            onClick={() => startEditUser(u)}
                            className="bg-amber-100 text-amber-700 px-4 py-2 rounded-xl text-[10px] font-black hover:bg-amber-200 transition-all"
                          >
                            แก้ไขข้อมูล
                          </button>
                          <button
                            onClick={() => handleDeleteUser(u.id, u.email)}
                            className="bg-red-600 text-white px-4 py-2 rounded-xl text-[10px] font-black shadow-sm hover:bg-red-700 active:scale-95 transition-all"
                          >
                            ลบรายชื่อออก
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
              {filteredUsers.length === 0 && (
                <p className="text-center text-slate-400 text-xs font-bold py-8">ไม่พบรายชื่อผู้ใช้ที่ค้นหา</p>
              )}
            </div>
          </div>
        )}

        {/* ==================== TAB 5: ผู้ดูแลระบบ ==================== */}
        {activeTab === "admins" && (
          <div className="space-y-8">
            <form onSubmit={handleAddAdmin} className="bg-white p-6 rounded-[2rem] border border-indigo-100 shadow-sm">
              <h2 className="text-sm font-black uppercase text-indigo-600 mb-1">+ เพิ่มผู้ดูแลระบบ (Admin)</h2>
              <p className="text-[11px] font-bold text-slate-400 mb-4">
                สามารถสร้างบัญชีผู้ดูแลใหม่ หรือกรอกอีเมลของผู้ใช้งานที่มีอยู่แล้วในระบบเพื่อเลื่อนขั้นเป็นผู้ดูแลได้ทันที
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="email"
                  placeholder="อีเมลผู้ดูแล *"
                  value={newAdminForm.email}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, email: e.target.value })}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-indigo-500"
                  required
                />
                <input
                  type="text"
                  placeholder="ชื่อ-นามสกุลผู้ดูแล"
                  value={newAdminForm.full_name}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, full_name: e.target.value })}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-indigo-500"
                />
                <input
                  type="password"
                  placeholder="รหัสผ่าน (อย่างน้อย 6 ตัวอักษร กรณีบัญชีใหม่)"
                  value={newAdminForm.password}
                  onChange={(e) => setNewAdminForm({ ...newAdminForm, password: e.target.value })}
                  className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-indigo-500"
                />
              </div>
              <button
                type="submit"
                className="mt-4 bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl text-xs font-black uppercase shadow-md active:scale-95 transition-all"
              >
                บันทึกเพิ่มผู้ดูแลระบบ
              </button>
            </form>

            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
              <h2 className="text-sm font-black uppercase text-slate-800 mb-4">รายชื่อผู้ดูแลระบบทั้งหมด ({adminUsersList.length} คน)</h2>
              <div className="divide-y divide-slate-100">
                {adminUsersList.map((adminUser) => {
                  const isSuperAdmin = ADMIN_EMAILS.map(e => e.toLowerCase()).includes((adminUser.email || "").toLowerCase());
                  const isSelf = (adminUser.email || "").toLowerCase() === currentUserEmail.toLowerCase();

                  return (
                    <div key={adminUser.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      {editingAdminId === adminUser.id ? (
                        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-2 items-center bg-indigo-50/50 p-3 rounded-2xl border border-indigo-200">
                          <input
                            type="text"
                            placeholder="ชื่อ-นามสกุลผู้ดูแล"
                            value={editAdminForm.full_name}
                            onChange={(e) => setEditAdminForm({ ...editAdminForm, full_name: e.target.value })}
                            className="p-2.5 bg-white border rounded-xl text-xs font-bold outline-none focus:border-indigo-500"
                          />
                          <input
                            type="password"
                            placeholder="รหัสผ่านใหม่ (เว้นว่างไว้หากไม่เปลี่ยน)"
                            value={editAdminForm.password}
                            onChange={(e) => setEditAdminForm({ ...editAdminForm, password: e.target.value })}
                            className="p-2.5 bg-white border rounded-xl text-xs font-bold outline-none focus:border-indigo-500"
                          />
                          <div className="flex gap-2 justify-end">
                            <button
                              onClick={() => handleSaveEditAdmin(adminUser.id)}
                              className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-[10px] font-black shadow-sm"
                            >
                              บันทึก
                            </button>
                            <button
                              onClick={() => setEditingAdminId(null)}
                              className="bg-slate-200 text-slate-700 px-3 py-2 rounded-xl text-[10px] font-black"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-black text-sm text-slate-800">
                                🛡️ {adminUser.user_metadata?.full_name || "ผู้ดูแลระบบ"}
                              </p>
                              <span className="bg-indigo-100 text-indigo-700 text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase">
                                {isSuperAdmin ? "Super Admin" : "Admin"}
                              </span>
                              {isSelf && (
                                <span className="bg-emerald-100 text-emerald-700 text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase">
                                  บัญชีของคุณ
                                </span>
                              )}
                            </div>
                            <p className="text-xs font-bold text-indigo-600 mt-0.5">{adminUser.email}</p>
                            <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                              เพิ่มเมื่อ: {new Date(adminUser.created_at).toLocaleDateString("th-TH")}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-2 flex-shrink-0">
                            <button
                              onClick={() => startEditAdmin(adminUser)}
                              className="bg-amber-100 text-amber-700 px-3.5 py-2 rounded-xl text-[10px] font-black hover:bg-amber-200 transition-all"
                            >
                              แก้ไข
                            </button>
                            {!isSuperAdmin && !isSelf && (
                              <>
                                <button
                                  onClick={() => handleDemoteAdmin(adminUser.id, adminUser.email)}
                                  className="bg-slate-200 text-slate-700 px-3.5 py-2 rounded-xl text-[10px] font-black hover:bg-slate-300 transition-all"
                                >
                                  ปลดสิทธิ์แอดมิน
                                </button>
                                <button
                                  onClick={() => handleDeleteUser(adminUser.id, adminUser.email)}
                                  className="bg-red-600 text-white px-3.5 py-2 rounded-xl text-[10px] font-black shadow-sm hover:bg-red-700 transition-all"
                                >
                                  ลบบัญชี
                                </button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 6: ระบบจัดการรายงาน (รวมยอดตามวันที่ + ตามห้อง/เดือน) ==================== */}
        {activeTab === "reports" && (
          <div className="space-y-8">
            {/* ส่วนที่ 1: เช็กยอดอุปกรณ์ตาม วัน / เดือน / ปี */}
            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h2 className="text-sm font-black uppercase text-slate-800">1. รายงานตรวจสอบจำนวนอุปกรณ์ตาม วัน / เดือน / ปี</h2>
                  <p className="text-[11px] font-bold text-slate-400">แสดงยอดคงเหลือ ณ สิ้นวันที่เลือก พร้อมสรุปยอดเบิก-คืนในวันนั้น</p>
                </div>
                <button
                  onClick={handleExportStockSnapshotCSV}
                  className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase shadow-sm hover:bg-emerald-700 active:scale-95 transition-all"
                >
                  📥 Export CSV ยอดตามวันที่ ({stockCheckDate})
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6 bg-blue-50/60 p-4 rounded-2xl border border-blue-100">
                <div>
                  <label className="block text-[10px] font-black text-blue-800 uppercase mb-1">📅 เลือกวัน / เดือน / ปี</label>
                  <input
                    type="date"
                    value={stockCheckDate}
                    onChange={(e) => setStockCheckDate(e.target.value)}
                    className="w-full p-3 bg-white border border-blue-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-400"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">ค้นหาชื่ออุปกรณ์ หรือ หมวดหมู่</label>
                  <input
                    type="text"
                    placeholder="พิมพ์ชื่ออุปกรณ์ หรือหมวดหมู่..."
                    value={stockCheckSearch}
                    onChange={(e) => setStockCheckSearch(e.target.value)}
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      <th className="py-3 px-3">ชื่ออุปกรณ์</th>
                      <th className="py-3 px-3 text-center">คงเหลือ ณ วันที่เลือก</th>
                      <th className="py-3 px-3 text-center">เบิกในวันนั้น</th>
                      <th className="py-3 px-3 text-center">คืนในวันนั้น</th>
                      <th className="py-3 px-3 text-center">ชำรุด</th>
                      <th className="py-3 px-3 text-right">สต็อกปัจจุบัน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {stockSnapshotList.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-3">
                          <p className="font-black text-slate-800 uppercase">{item.name}</p>
                          <p className="text-[10px] font-bold text-slate-400">{item.category || "ทั่วไป"}</p>
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <span className="inline-block bg-blue-100 text-blue-700 font-black px-3 py-1 rounded-lg text-sm">
                            {item.stockAtEndOfDate}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold text-amber-600">
                          {item.withdrawnOnDate > 0 ? `-${item.withdrawnOnDate}` : "-"}
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold text-emerald-600">
                          {item.returnedOnDate > 0 ? `+${item.returnedOnDate}` : "-"}
                        </td>
                        <td className="py-3.5 px-3 text-center font-bold text-red-500">
                          {item.damagedOnDate > 0 ? `-${item.damagedOnDate}` : "-"}
                        </td>
                        <td className="py-3.5 px-3 text-right font-black text-slate-500">
                          {item.stock} ชิ้น
                        </td>
                      </tr>
                    ))}
                    {stockSnapshotList.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400 font-bold text-xs uppercase">
                          ไม่พบรายการอุปกรณ์ที่ค้นหา
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* ส่วนที่ 2: ประวัติการเบิก-จ่ายตามช่วงเวลา (เดือน/ปี) และชั้นเรียน/ห้องเรียน */}
            <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h2 className="text-sm font-black uppercase text-slate-800">2. รายงานการเบิก-จ่ายอุปกรณ์ตามช่วงเวลา (เดือน/ปี) และชั้นเรียน/ห้องเรียน</h2>
                  <p className="text-[11px] font-bold text-slate-400">กรองข้อมูลตามเดือน-ปี ชั้นปี และห้องเรียนที่นำอุปกรณ์ไปใช้งาน</p>
                </div>
                <button
                  onClick={handleExportClassLogsCSV}
                  className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-[10px] font-black uppercase shadow-sm hover:bg-emerald-700 active:scale-95 transition-all"
                >
                  📥 Export CSV ตามห้อง/เดือน ({filterMonthYear || "ทั้งหมด"})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-6 bg-blue-50/60 p-4 rounded-2xl border border-blue-100">
                <div>
                  <label className="block text-[10px] font-black text-blue-800 uppercase mb-1">🗓️ ช่วงเวลา (เดือน / ปี)</label>
                  <div className="flex gap-1.5">
                    <input
                      type="month"
                      value={filterMonthYear}
                      onChange={(e) => setFilterMonthYear(e.target.value)}
                      className="w-full p-2.5 bg-white border border-blue-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-400"
                    />
                    {filterMonthYear && (
                      <button
                        onClick={() => setFilterMonthYear("")}
                        className="px-2.5 bg-slate-200 text-slate-700 rounded-xl text-xs font-black"
                        title="ดูทุกเดือน"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-blue-800 uppercase mb-1">🎓 ชั้นเรียน (ชั้นปี)</label>
                  <select
                    value={filterYearLevel}
                    onChange={(e) => setFilterYearLevel(e.target.value)}
                    className="w-full p-2.5 bg-white border border-blue-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-400"
                  >
                    <option value="">ทุกชั้นปี</option>
                    {availableYearLevels.map((yr) => (
                      <option key={yr} value={yr}>
                        ชั้นปี {yr}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-blue-800 uppercase mb-1">🏫 ห้องเรียน</label>
                  <select
                    value={filterRoom}
                    onChange={(e) => setFilterRoom(e.target.value)}
                    className="w-full p-2.5 bg-white border border-blue-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-blue-400"
                  >
                    <option value="">ทุกห้องเรียน</option>
                    {availableRooms.map((rm) => (
                      <option key={rm} value={rm}>
                        ห้อง {rm}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">🔍 ค้นหาชื่ออุปกรณ์ / ผู้เบิก</label>
                  <input
                    type="text"
                    placeholder="พิมพ์ชื่ออุปกรณ์หรือผู้เบิก..."
                    value={filterClassSearch}
                    onChange={(e) => setFilterClassSearch(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <p className="text-[11px] font-bold text-slate-400 mb-3">พบทั้งหมด {filteredClassLogs.length} รายการ</p>

              <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] font-black uppercase text-slate-400 tracking-wider">
                      <th className="py-3 px-3">วัน / เวลา</th>
                      <th className="py-3 px-3">ชั้นปี / ห้องเรียน</th>
                      <th className="py-3 px-3">ชื่ออุปกรณ์</th>
                      <th className="py-3 px-3 text-center">จำนวน</th>
                      <th className="py-3 px-3 text-center">ประเภท</th>
                      <th className="py-3 px-3">ผู้ทำรายการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredClassLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-3.5 px-3 text-[11px] font-bold text-slate-500 whitespace-nowrap">
                          {new Date(log.created_at).toLocaleString("th-TH", {
                            day: "2-digit",
                            month: "2-digit",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit"
                          })}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {log.extractedYear || log.extractedRoom ? (
                            <span className="inline-block bg-indigo-50 text-indigo-700 font-black px-2.5 py-1 rounded-lg text-[11px]">
                              {log.extractedYear ? `ชั้นปี ${log.extractedYear}` : ""}{" "}
                              {log.extractedRoom ? `ห้อง ${log.extractedRoom}` : ""}
                            </span>
                          ) : (
                            <span className="text-slate-400 font-bold text-[11px]">-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-black text-slate-800 uppercase">
                          {log.product_name}
                        </td>
                        <td className="py-3.5 px-3 text-center font-black text-blue-600">
                          x{log.amount}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <span
                            className={`text-[9px] font-black px-2 py-0.5 rounded-md uppercase ${
                              log.type === "withdraw"
                                ? "bg-amber-100 text-amber-700"
                                : log.type === "damaged"
                                ? "bg-red-100 text-red-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {log.type === "withdraw" ? "เบิกของ" : log.type === "damaged" ? "ชำรุด" : "คืนของ"}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-bold text-slate-600">
                          {log.borrower_name}
                        </td>
                      </tr>
                    ))}
                    {filteredClassLogs.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-400 font-bold text-xs uppercase">
                          ไม่พบประวัติการเบิก-จ่ายตามช่วงเวลาและชั้นเรียนที่เลือก
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 7: ประวัติเบิก-คืน ==================== */}
        {activeTab === "history" && (
          <div className="bg-white rounded-[2rem] border border-slate-100 shadow-sm p-6">
            <h2 className="text-sm font-black uppercase text-slate-800 mb-4">ค้นหาประวัติการเบิก-คืนทั้งหมด (รายชื่อ / วัน-เดือน-ปี)</h2>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-6 bg-slate-50 p-4 rounded-2xl border border-slate-200/70">
              <div className="md:col-span-2">
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">ค้นหาจากรายชื่อ (อีเมล) หรือชื่ออุปกรณ์</label>
                <input
                  type="text"
                  placeholder="พิมพ์อีเมล หรือชื่ออุปกรณ์..."
                  value={logSearchText}
                  onChange={(e) => setLogSearchText(e.target.value)}
                  className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">เลือกวัน / เดือน / ปี</label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={logSearchDate}
                    onChange={(e) => setLogSearchDate(e.target.value)}
                    className="w-full p-3 bg-white border border-slate-200 rounded-xl text-xs font-bold outline-none focus:border-blue-500"
                  />
                  {logSearchDate && (
                    <button
                      onClick={() => setLogSearchDate("")}
                      className="px-3 bg-slate-200 text-slate-700 rounded-xl text-xs font-black"
                      title="ล้างวันที่"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>

            <p className="text-[11px] font-bold text-slate-400 mb-3">พบทั้งหมด {filteredLogs.length} รายการ</p>

            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
              {filteredLogs.map((log) => (
                <div key={log.id} className="p-4 rounded-2xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm text-slate-800 uppercase">{log.product_name}</span>
                      <span className="text-xs font-black text-blue-600">x{log.amount}</span>
                      <span
                        className={`text-[9px] font-black px-2 py-0.5 rounded-md uppercase ${
                          log.type === "withdraw"
                            ? "bg-amber-100 text-amber-700"
                            : log.type === "damaged"
                            ? "bg-red-100 text-red-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {log.type === "withdraw" ? "เบิกของ" : log.type === "damaged" ? "ชำรุด" : "คืนของ"}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-500 mt-0.5">ผู้ทำรายการ: {log.borrower_name}</p>
                    {log.return_date && (
                      <p className="text-[10px] font-bold text-amber-600">
                        กำหนดคืน: {new Date(log.return_date).toLocaleString("th-TH", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </p>
                    )}
                  </div>
                  <div className="text-right text-[11px] font-bold text-slate-400">
                    {new Date(log.created_at).toLocaleString("th-TH", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit"
                    })}
                  </div>
                </div>
              ))}
              {filteredLogs.length === 0 && (
                <p className="text-center text-slate-400 font-bold py-10 text-xs uppercase">ไม่พบประวัติตามเงื่อนไขที่ค้นหา</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}