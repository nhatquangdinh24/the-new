"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, UserRound, X, Bell } from "lucide-react";
import { createClient } from "../lib/supabase";

const items = [
  { label: "Trang chủ", href: "/" },
  { label: "Hướng dẫn giải", href: "/guide" },

  { label: "Thông báo", href: "/announcements" },
  { label: "Hoạt động", href: "/activity" },
  { label: "Nhóm chat", href: "/chat" },
  { label: "Thành tích & BXH", href: "/achievements" },
  { label: "Cơ cấu tổ chức", href: "/organization" },
  { label: "Tài khoản", href: "/account" },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadActivity,setUnreadActivity]=useState(0);
  const [hasNewChat,setHasNewChat]=useState(false);
  const [account, setAccount] = useState<{ loading: boolean; id: string; username: string; avatarUrl: string }>({
    loading: true, id: "", username: "", avatarUrl: "",
  });

  useEffect(() => {
    if (pathname === "/login") {
      setAccount({ loading: false, id: "", username: "", avatarUrl: "" });
      return;
    }
    const supabase = createClient();
    let active = true;
    const load = async (user: { id: string } | null) => {
      if (!user) {
        if (active) {setAccount({ loading: false, id: "", username: "", avatarUrl: "" });setUnreadActivity(0);setHasNewChat(false);}
        return;
      }
      const [{count:activityCount},{data:chatRows}] = await Promise.all([
        supabase.from("member_notifications").select("id",{count:"exact",head:true}).is("read_at",null).is("deleted_at",null),
        supabase.from("chat_messages").select("id,author_id,created_at").neq("author_id",user.id).order("created_at",{ascending:false}).limit(1),
      ]);
      if(active){setUnreadActivity(activityCount??0);setHasNewChat(Boolean(chatRows?.length));}
      const { data } = await supabase.from("profiles").select("username,avatar_url").eq("id", user.id).maybeSingle();
      let avatarUrl = "";
      const avatarPath = data?.avatar_url ?? null;
      if (avatarPath?.startsWith("http")) avatarUrl = avatarPath;
      else if (avatarPath) {
        const { data: signed } = await supabase.storage.from("club-media").createSignedUrl(avatarPath, 43200);
        avatarUrl = signed?.signedUrl ?? "";
      }
      if (active) setAccount({ loading: false, id: user.id, username: data?.username ?? "account", avatarUrl });
    };
    void supabase.auth.getSession().then(({ data }) => load(data.session?.user ?? null));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      Promise.resolve().then(() => load(session?.user ?? null));
    });
    const refreshProfile = () => { void supabase.auth.getUser().then(({ data }) => load(data.user ?? null)); };
    window.addEventListener("profile-updated", refreshProfile);
    return () => { active = false; listener.subscription.unsubscribe(); window.removeEventListener("profile-updated", refreshProfile); };
  }, [pathname]);

  if (pathname === "/login") return null;

  const isActive = (item: (typeof items)[number]) => pathname === item.href;


  async function signOut() {
    await createClient().auth.signOut();
    setAccount({ loading: false, id: "", username: "", avatarUrl: "" });
    router.push("/");
    router.refresh();
  }

  return (
    <header className="topbar">
      <Link className="brand" href="/">
        <Image src="/club-logo.webp" alt="The Scrambled" width={54} height={54}/>
        <span><b>The Scrambled</b><small>CLB Rubik NTH</small></span>
      </Link>
      <button className="mobile-menu" onClick={() => setMenuOpen(value => !value)} aria-label="Mở menu">
        {menuOpen ? <X/> : <Menu/>}
      </button>
      <nav className={menuOpen ? "nav open" : "nav"} aria-label="Điều hướng chính">
        {items.map(item => (
          <Link key={item.href} href={item.href} className={isActive(item) ? "active" : ""}
            onClick={() => setMenuOpen(false)}>{item.label}{item.href==="/activity"&&unreadActivity>0||item.href==="/chat"&&hasNewChat?<i className="nav-unread-dot" aria-label="Có cập nhật mới"/>:null}</Link>
        ))}
      </nav>
      {account.loading ? <button className="primary login-btn" disabled>...</button> :
        account.id ? <div className="home-account">
          <Link href="/account" className="home-account-link">
            <span className="home-account-icon">{account.avatarUrl ? <img src={account.avatarUrl} alt="" /> : <UserRound size={16}/>}</span>
            <span className="home-account-text"><b>@{account.username}</b><small>Tài khoản</small></span>
          </Link>
          <button className="home-logout" onClick={signOut} title="Đăng xuất"><LogOut size={16}/></button>
        </div> :
        <button className="primary login-btn" onClick={() => router.push("/login")}>Đăng nhập</button>}
    </header>
  );
}
