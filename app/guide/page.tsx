"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BookOpen, LoaderCircle } from "lucide-react";
import { createClient } from "../../lib/supabase";

type Method = { id: string; name: string; description: string };
type Step = { id: string; method_id: string; name: string; description: string; sort_order: number };
type Formula = { case_name: string; algorithm: string; notes: string };

export default function GuidePage() {
  const supabase = useMemo(() => createClient(), []);
  const [methods, setMethods] = useState<Method[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [selected, setSelected] = useState<Step | null>(null);
  const [formulas, setFormulas] = useState<Formula[]>([]);
  const [loading, setLoading] = useState(true);
  const [formulaLoading, setFormulaLoading] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from("solve_methods").select("id,name,description").order("sort_order"),
      supabase.from("solve_steps").select("id,method_id,name,description,sort_order").order("sort_order"),
    ]).then(([methodResult, stepResult]) => {
      if (!active) return;
      setMethods((methodResult.data ?? []) as Method[]);
      setSteps((stepResult.data ?? []) as Step[]);
      setLoading(false);
    });
    return () => { active = false; };
  }, [supabase]);

  useEffect(() => {
    let active = true;
    if (!selected) { setFormulas([]); return; }
    setFormulaLoading(true);
    void supabase.from("algorithms").select("case_name,algorithm,notes")
      .eq("step_id", selected.id).order("created_at", { ascending: false })
      .then(({ data }) => {
        if (active) { setFormulas((data ?? []) as Formula[]); setFormulaLoading(false); }
      });
    return () => { active = false; };
  }, [selected, supabase]);

  return (
    <main className="section-page">
      <div className="section-shell">
        <Link href="/" className="auth-back"><ArrowLeft size={17}/> Trang chủ</Link>
        <header className="section-heading">
          <span className="leadership-kicker">THE SCRAMBLED · SOLVING GUIDE</span>
          <h1>Hướng dẫn giải</h1>
          <p>Chọn phương pháp, mở từng bước và xem công thức do ban chuyên môn chia sẻ.</p>
        </header>
        {loading ? <div className="panel section-loading"><LoaderCircle className="auth-spin"/> Đang tải phương pháp giải...</div> :
          selected ? <section className="panel guide-detail">
            <button className="secondary" onClick={() => setSelected(null)}><ArrowLeft size={16}/> Tất cả phương pháp</button>
            <span className="leadership-label">{methods.find(method => method.id === selected.method_id)?.name}</span>
            <h2>{selected.name}</h2>
            {selected.description && <p className="muted">{selected.description}</p>}
            <h3>Công thức đã đăng</h3>
            {formulaLoading ? <p className="muted">Đang tải công thức...</p> :
              formulas.length === 0 ? <div className="guide-empty"><BookOpen size={26}/><strong>Chưa có công thức cho bước này</strong><p>Công thức sẽ xuất hiện tại đây khi ban chuyên môn đăng bài.</p></div> :
              <div className="guide-formula-list">{formulas.map((formula,index) => <article className="guide-formula" key={index}>
                <h4>{formula.case_name}</h4><code>{formula.algorithm}</code>{formula.notes && <p>{formula.notes}</p>}
              </article>)}</div>}
            <Link className="secondary guide-manage-link" href="/club?tab=formulas">Mở kho công thức</Link>
          </section> :
          <div className="guide-method-grid">
            {methods.map(method => <section className="panel guide-method" key={method.id}>
              <h2>{method.name}</h2>{method.description && <p>{method.description}</p>}
              <div className="guide-step-list">{steps.filter(step => step.method_id === method.id).map(step =>
                <button key={step.id} onClick={() => setSelected(step)}>{step.name}<span>→</span></button>)}
                {steps.filter(step => step.method_id === method.id).length === 0 && <small className="muted">Chưa có bước giải.</small>}
              </div>
            </section>)}
            {methods.length === 0 && <div className="panel guide-empty"><strong>Chưa có phương pháp giải</strong><p>Danh mục phương pháp sẽ hiển thị sau khi được thiết lập.</p></div>}
          </div>}
      </div>
    </main>
  );
}
