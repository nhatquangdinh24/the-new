"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, UserRound, X } from "lucide-react";
import { createClient } from "../lib/supabase";

const items = [
  { label: "Trang chủ", href: "/" },
  { label: "Hướng dẫn giải", href: "/guide" },
  { label: "Thông báo", href: "/club?tab=announcements" },
  { label: "Nhóm chat", href: "/club?tab=chat" },
  { label: "Thành tích & BXH", href: "/achievements" },
  { label: "Cơ cấu tổ chức", href: "/organization" },
  { label: "Tài khoản", href: "/account" },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("");
  const [account, setAccount] = useState<{ loading: boolean; id: string; username: string }>({
    loading: true, id: "", username: "",
  });

  useEffect(() => {
    if (pathname === "/login") {
      setAccount({ loading: false, id: "", username: "" });
      return;
    }
    const supabase = createClient();
    let active = true;
    const load = async (user: { id: string } | null) => {
      if (!user) {
        if (active) setAccount({ loading: false, id: "", username: "" });
        return;
      }
      const { data } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
      if (active) setAccount({ loading: false, id: user.id, username: data?.username ?? "account" });
    };
    void supabase.auth.getSession().then(({ data }) => load(data.session?.user ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      Promise.resolve().then(() => load(session?.user ?? null));
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [pathname]);

  useEffect(() => {
    const update = () => setActiveTab(new URLSearchParams(window.location.search).get("tab") ?? "");
    update();
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, [pathname]);

  if (pathname === "/login") return null;

  const isActive = (item: (typeof items)[number]) => {
    if (item.href === "/") return pathname === "/";
    if (item.href === "/club?tab=announcements") return pathname === "/club" && activeTab !== "chat";
    if (item.href === "/club?tab=chat") return pathname === "/club" && activeTab === "chat";
    return pathname === item.href;
  };

  async function signOut() {
    await createClient().auth.signOut();
    setAccount({ loading: false, id: "", username: "" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="topbar">
      <Link className="brand" href="/">
        <Image src="/club-logo.webp" alt="The Scrambled" width={54} height={54}/>
        <span><b>The Scrambled</b><small>CLB Rubik NTH</small></span>
      </Link>
      <div className="school-pill">
        <Image src="/school-logo.webp" alt="Logo trường" width={36} height={36}/>
        <span>Trường THPT Nguyễn Thượng Hiền</span>
      </div>
      <button className="mobile-menu" onClick={() => setMenuOpen(value => !value)} aria-label="Mở menu">
        {menuOpen ? <X/> : <Menu/>}
      </button>
      <nav className={menuOpen ? "nav open" : "nav"} aria-label="Điều hướng chính">
        {items.map(item => (
          <Link key={item.href} href={item.href} className={isActive(item) ? "active" : ""}
            onClick={() => { setMenuOpen(false); const tab = item.href === "/club?tab=chat" ? "chat" : item.href === "/club?tab=announcements" ? "announcements" : ""; if (tab) { setActiveTab(tab); window.dispatchEvent(new CustomEvent("the-scrambled:club-tab", { detail: tab })); } }}>{item.label}</Link>
        ))}
      </nav>
      {account.loading ? <button className="primary login-btn" disabled>...</button> :
        account.id ? <div className="home-account">
          <Link href="/account" className="home-account-link">
            <span className="home-account-icon"><UserRound size={16}/></span>
            <span className="home-account-text"><b>@{account.username}</b><small>Tài khoản</small></span>
          </Link>
          <button className="home-logout" onClick={signOut} title="Đăng xuất"><LogOut size={16}/></button>
        </div> :
        <button className="primary login-btn" onClick={() => router.push("/login")}>Đăng nhập</button>}
    </header>
  );
}
