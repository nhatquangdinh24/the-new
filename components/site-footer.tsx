import Image from "next/image";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-brand">
        <Image src="/club-logo.webp" alt="The Scrambled" width={54} height={54}/>
        <span><b>The Scrambled</b><small>CLB Rubik THPT Nguyễn Thượng Hiền</small></span>
      </div>
      <a href="https://www.facebook.com/profile.php?id=61595983403044" target="_blank" rel="noreferrer">
        Liên hệ chúng tôi tại <strong>Fanpage Facebook chính thức</strong>　→
      </a>
      <small>© 2026 The Scrambled · THPT Nguyễn Thượng Hiền</small>
    </footer>
  );
}
