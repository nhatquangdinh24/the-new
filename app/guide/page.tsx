"use client";

import Link from "next/link";
import { type ClipboardEvent, type FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, BookOpen, CheckCircle2, ChevronRight, Download, ImagePlus,
  LoaderCircle, Pencil, Plus, Save, Trash2, X,
} from "lucide-react";
import { createClient } from "../../lib/supabase";

type Method = { id: string; name: string; description: string };
type Step = {
  id: string;
  method_id: string;
  parent_step_id: string | null;
  name: string;
  description: string;
  sort_order: number;
};
type Attachment = { path: string; name: string; mimeType: string; size: number; url?: string; downloadUrl?: string };
type Formula = {
  id: string;
  author_id: string | null;
  case_name: string;
  algorithm: string;
  notes: string;
  attachments: Attachment[];
  created_at: string;
};
type AuthorProfile = { id: string; display_name: string; username: string };

function AttachmentPreview({ items }: { items: Attachment[] }) {
  if (!items.length) return null;
  if (items.length === 1 && items[0].mimeType.startsWith("image/") && items[0].url) {
    const item = items[0];
    return (
      <div className="club-attachments club-attachments-single-image">
        <figure className="club-attachment-hero">
          <a href={item.url} target="_blank" rel="noreferrer" aria-label={"Mở ảnh " + item.name}>
            <img src={item.url} alt={item.name}/>
          </a>
          <figcaption>
            <a className="club-attachment-download" href={item.downloadUrl || item.url} target="_blank" rel="noreferrer" download={item.name}>
              <Download size={15}/> {item.name} · Mở / lưu ảnh
            </a>
          </figcaption>
        </figure>
      </div>
    );
  }
  return (
    <div className="guide-attachment-grid">
      {items.map(item => (
        <a className="guide-attachment-item" href={item.downloadUrl || item.url || "#"} key={item.path} target="_blank" rel="noreferrer" download={item.name}>
          {item.mimeType.startsWith("image/") && item.url
            ? <img src={item.url} alt={item.name}/>
            : <span className="guide-attachment-file"><Download size={19}/></span>}
          <span><strong>{item.name}</strong><small>Mở / lưu tệp · {Math.max(1, Math.round(item.size / 1024))} KB</small></span>
        </a>
      ))}
    </div>
  );
}

export default function GuidePage() {
  const supabase = useMemo(() => createClient(), []);
  const [methods, setMethods] = useState<Method[]>([]);
  const [steps, setSteps] = useState<Step[]>([]);
  const [selected, setSelected] = useState<Step | null>(null);
  const [formulas, setFormulas] = useState<Formula[]>([]);
  const [authorNames, setAuthorNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [formulaLoading, setFormulaLoading] = useState(false);
  const [userId, setUserId] = useState("");
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const [formulaBusy, setFormulaBusy] = useState(false);
  const [formulaError, setFormulaError] = useState("");
  const [formulaNotice, setFormulaNotice] = useState("");
  const [editingFormulaId, setEditingFormulaId] = useState("");
  const [formulaTitle, setFormulaTitle] = useState("");
  const [formulaAlgorithm, setFormulaAlgorithm] = useState("");
  const [formulaNotes, setFormulaNotes] = useState("");
  const [formulaFiles, setFormulaFiles] = useState<File[]>([]);
  const [editingAttachments, setEditingAttachments] = useState<Attachment[]>([]);

  const canPostFormula = roleIds.some(id => ["leader", "solving-guide", "head-solving-guide"].includes(id));
  const canManageAllFormulas = roleIds.includes("leader") || roleIds.includes("head-solving-guide");
  const selectedChildren = selected ? steps.filter(step => step.parent_step_id === selected.id) : [];
  const selectedMethod = selected ? methods.find(method => method.id === selected.method_id) : null;
  const topLevelSteps = useMemo(() => steps.filter(step => !step.parent_step_id), [steps]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      supabase.from("solve_methods").select("id,name,description").order("sort_order"),
      supabase.from("solve_steps").select("id,method_id,parent_step_id,name,description,sort_order").order("sort_order"),
      supabase.auth.getSession(),
    ]).then(async ([methodResult, stepResult, sessionResult]) => {
      if (!active) return;
      setMethods((methodResult.data ?? []) as Method[]);
      setSteps((stepResult.data ?? []) as Step[]);
      const user = sessionResult.data.session?.user;
      if (user) {
        setUserId(user.id);
        const { data: roles } = await supabase.from("profile_roles").select("role_id").eq("profile_id", user.id);
        if (active) setRoleIds((roles ?? []).map(row => row.role_id));
      }
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [supabase]);

  const signAttachments = useCallback(async (input: unknown): Promise<Attachment[]> => {
    const rows = Array.isArray(input) ? input as Attachment[] : [];
    return Promise.all(rows.map(async item => {
      if (!item?.path) return item;
      if (item.path.startsWith("http")) return { ...item, url: item.path };
      const [{ data: viewData }, { data: downloadData }] = await Promise.all([
        supabase.storage.from("club-media").createSignedUrl(item.path, 60 * 60 * 12),
        supabase.storage.from("club-media").createSignedUrl(item.path, 60 * 60 * 12, { download: item.name }),
      ]);
      return { ...item, url: viewData?.signedUrl ?? "", downloadUrl: downloadData?.signedUrl ?? viewData?.signedUrl ?? "" };
    }));
  }, [supabase]);

  const loadFormulas = useCallback(async () => {
    if (!selected || steps.some(step => step.parent_step_id === selected.id)) {
      setFormulas([]);
      setAuthorNames({});
      setFormulaLoading(false);
      return;
    }
    setFormulaLoading(true);
    const { data, error: queryError } = await supabase.from("algorithms")
      .select("id,author_id,case_name,algorithm,notes,attachments,created_at")
      .eq("step_id", selected.id).order("created_at", { ascending: false });
    if (queryError) setFormulaError(queryError.message);
    const rows = await Promise.all((data ?? []).map(async row => ({
      ...row,
      attachments: await signAttachments(row.attachments),
    }))) as Formula[];
    if (rows.length) {
      const authorIds = Array.from(new Set(rows.map(row => row.author_id).filter((id): id is string => Boolean(id))));
      if (authorIds.length && userId) {
        const { data: profiles } = await supabase.from("profiles")
          .select("id,display_name,username").in("id", authorIds);
        const names: Record<string, string> = {};
        for (const profile of (profiles ?? []) as AuthorProfile[]) {
          names[profile.id] = profile.display_name || profile.username;
        }
        setAuthorNames(names);
      } else setAuthorNames({});
    } else setAuthorNames({});
    setFormulas(rows);
    setFormulaLoading(false);
  }, [selected, steps, supabase, signAttachments, userId]);

  useEffect(() => {
    void loadFormulas();
  }, [loadFormulas]);

  function resetFormulaEditor() {
    setEditingFormulaId("");
    setFormulaTitle("");
    setFormulaAlgorithm("");
    setFormulaNotes("");
    setFormulaFiles([]);
    setEditingAttachments([]);
    setFormulaError("");
  }

  function editFormula(item: Formula) {
    setEditingFormulaId(item.id);
    setFormulaTitle(item.case_name);
    setFormulaAlgorithm(item.algorithm);
    setFormulaNotes(item.notes || "");
    setFormulaFiles([]);
    setEditingAttachments(item.attachments);
    setFormulaError("");
    setFormulaNotice("");
  }

  function handleFormulaPaste(event: ClipboardEvent<HTMLDivElement>) {
    const imageItems = Array.from(event.clipboardData.items).filter(item => item.type.startsWith("image/"));
    if (!imageItems.length) return;
    event.preventDefault();
    const pasted = imageItems.map((item, index) => {
      const source = item.getAsFile();
      if (!source) return null;
      const extension = source.type.split("/")[1]?.replace("jpeg", "jpg") || "png";
      return new File([source], "rubik-case-" + Date.now() + "-" + index + "." + extension, { type: source.type });
    }).filter((file): file is File => file !== null);
    if (pasted.length) {
      setFormulaFiles(current => [...current, ...pasted]);
      setFormulaNotice("Đã nhận ảnh từ clipboard. Ảnh sẽ được tải lên khi lưu công thức.");
    }
  }

  async function uploadFormulaFiles(files: File[]): Promise<Attachment[]> {
    const uploaded: Attachment[] = [];
    for (const file of files) {
      if (!file.type.startsWith("image/") && file.size > 50 * 1024 * 1024) {
        throw new Error("Tệp không được vượt quá 50 MB: " + file.name);
      }
      if (file.size > 50 * 1024 * 1024) throw new Error("Ảnh không được vượt quá 50 MB: " + file.name);
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90);
      const path = "club/" + userId + "/" + crypto.randomUUID() + "-" + safeName;
      const { error: uploadError } = await supabase.storage.from("club-media").upload(path, file, {
        contentType: file.type || "application/octet-stream",
        cacheControl: "3600",
        upsert: false,
      });
      if (uploadError) throw new Error("Không thể tải tệp " + file.name + ": " + uploadError.message);
      uploaded.push({ path, name: file.name, mimeType: file.type || "application/octet-stream", size: file.size });
    }
    return uploaded;
  }

  async function submitFormula(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canPostFormula || !userId || !selected || selectedChildren.length) return;
    setFormulaBusy(true);
    setFormulaError("");
    setFormulaNotice("");
    let newlyUploaded: Attachment[] = [];
    try {
      newlyUploaded = await uploadFormulaFiles(formulaFiles);
      const attachments = [...editingAttachments, ...newlyUploaded];
      const payload = {
        step_id: selected.id,
        case_name: formulaTitle.trim(),
        algorithm: formulaAlgorithm.trim(),
        notes: formulaNotes.trim(),
        attachments,
        updated_at: new Date().toISOString(),
      };
      let writeError: { message: string } | null = null;
      if (editingFormulaId) {
        const result = await supabase.from("algorithms").update(payload).eq("id", editingFormulaId);
        writeError = result.error;
      } else {
        const result = await supabase.from("algorithms").insert({ ...payload, author_id: userId });
        writeError = result.error;
      }
      if (writeError) throw new Error(writeError.message);

      const previous = formulas.find(item => item.id === editingFormulaId);
      const removedPaths = (previous?.attachments ?? [])
        .filter(item => !attachments.some(attachment => attachment.path === item.path))
        .map(item => item.path).filter(path => !path.startsWith("http"));
      if (removedPaths.length) await supabase.storage.from("club-media").remove(removedPaths);

      setFormulaNotice(editingFormulaId ? "Đã cập nhật công thức." : "Đã đăng công thức vào đúng bước giải.");
      resetFormulaEditor();
      await loadFormulas();
    } catch (failure) {
      if (newlyUploaded.length) {
        const paths = newlyUploaded.map(item => item.path);
        await supabase.storage.from("club-media").remove(paths);
      }
      setFormulaError(failure instanceof Error ? failure.message : "Không thể lưu công thức.");
    } finally {
      setFormulaBusy(false);
    }
  }

  async function deleteFormula(item: Formula) {
    if (!(canManageAllFormulas || item.author_id === userId)) return;
    if (!window.confirm("Xóa công thức “" + item.case_name + "”? Thao tác này không thể hoàn tác.")) return;
    setFormulaBusy(true);
    setFormulaError("");
    const { error: deleteError } = await supabase.from("algorithms").delete().eq("id", item.id);
    if (deleteError) setFormulaError(deleteError.message);
    else {
      const paths = item.attachments.map(file => file.path).filter(path => !path.startsWith("http"));
      if (paths.length) await supabase.storage.from("club-media").remove(paths);
      if (editingFormulaId === item.id) resetFormulaEditor();
      setFormulaNotice("Đã xóa công thức.");
      await loadFormulas();
    }
    setFormulaBusy(false);
  }

  const selectedParent = selected?.parent_step_id
    ? steps.find(step => step.id === selected.parent_step_id) ?? null
    : null;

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
          selected ? selectedChildren.length ? (
            <section className="panel guide-detail guide-step-group">
              <button className="secondary" onClick={() => setSelected(null)}><ArrowLeft size={16}/> Tất cả phương pháp</button>
              <span className="leadership-label">{selectedMethod?.name}</span>
              <h2>{selected.name}</h2>
              <p className="muted">Chọn một trong bốn bước để xem công thức và hình ảnh hướng dẫn.</p>
              <div className="guide-step-list guide-substep-list">
                {selectedChildren.sort((a,b) => a.sort_order-b.sort_order).map((step,index) => (
                  <button key={step.id} onClick={() => setSelected(step)}>
                    <span className="guide-substep-number">{index+1}</span>{step.name}<ChevronRight size={17}/>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            <section className="panel guide-detail">
              <button className="secondary" onClick={() => setSelected(selectedParent)}><ArrowLeft size={16}/> {selectedParent ? "Hoàn thiện tầng 3" : "Tất cả phương pháp"}</button>
              <span className="leadership-label">{selectedMethod?.name}</span>
              <h2>{selected.name}</h2>
              {selected.description && <p className="muted">{selected.description}</p>}
              <div className="guide-formula-section">
                <div className="guide-formula-heading">
                  <div><span className="leadership-label">SOLVING FORMULAS</span><h3>Công thức đã đăng</h3></div>
                  <span className="club-count">{formulas.length} công thức</span>
                </div>
                {formulaLoading ? <p className="muted">Đang tải công thức...</p> :
                  formulas.length === 0 ? <div className="guide-empty"><BookOpen size={26}/><strong>Chưa có công thức cho bước này</strong><p>Công thức và hình ảnh sẽ xuất hiện tại đây khi ban chuyên môn đăng bài.</p></div> :
                  <div className="guide-formula-list">{formulas.map(item => (
                    <article className="guide-formula" key={item.id}>
                      <div className="guide-formula-post-meta">
                        <span>{item.author_id ? authorNames[item.author_id] || "Thành viên CLB" : "Thành viên đã rời CLB"}</span>
                        <time>{new Intl.DateTimeFormat("vi-VN",{dateStyle:"medium",timeStyle:"short"}).format(new Date(item.created_at))}</time>
                      </div>
                      <h4>{item.case_name}</h4>
                      <code>{item.algorithm}</code>
                      {item.notes && <p>{item.notes}</p>}
                      <AttachmentPreview items={item.attachments}/>
                      {(canManageAllFormulas || item.author_id === userId) && <div className="guide-formula-actions">
                        <button type="button" className="secondary" onClick={() => editFormula(item)} disabled={formulaBusy}><Pencil size={14}/> Chỉnh sửa</button>
                        <button type="button" className="account-danger" onClick={() => void deleteFormula(item)} disabled={formulaBusy}><Trash2 size={14}/> Xóa công thức</button>
                      </div>}
                    </article>
                  ))}</div>}
              </div>

              {canPostFormula && <section className="guide-formula-composer">
                <div className="guide-formula-heading">
                  <div><span className="leadership-label">FORMULA WORKSHOP</span><h3>{editingFormulaId ? "Chỉnh sửa công thức" : "Ổ đăng công thức"}</h3></div>
                  {editingFormulaId && <button type="button" className="secondary" onClick={resetFormulaEditor}><X size={14}/> Hủy chỉnh sửa</button>}
                </div>
                <p className="muted">Chỉ thành viên có thẻ Hướng dẫn giải, Head Hướng dẫn giải hoặc Leader mới nhìn thấy khu vực đăng bài.</p>
                {formulaError && <div className="auth-error">{formulaError}</div>}
                {formulaNotice && <div className="auth-success"><CheckCircle2 size={16}/>{formulaNotice}</div>}
                <form className="guide-formula-form" onSubmit={submitFormula}>
                  <label>Tên trường hợp<input value={formulaTitle} onChange={event => setFormulaTitle(event.target.value)} maxLength={160} required placeholder="Ví dụ: Dấu cộng vàng, Sune, Anti-Sune..."/></label>
                  <label>Chuỗi công thức<input value={formulaAlgorithm} onChange={event => setFormulaAlgorithm(event.target.value)} required placeholder="R U R' U R U2 R'"/></label>
                  <label>Giải thích và lưu ý<textarea value={formulaNotes} onChange={event => setFormulaNotes(event.target.value)} rows={4} placeholder="Mô tả cách nhận biết trường hợp, hướng đặt khối và lưu ý khi xoay..."/></label>
                  {editingAttachments.length > 0 && <div className="guide-existing-attachments">
                    <strong>Ảnh / tệp đã đính kèm</strong>
                    <div>{editingAttachments.map(item => <span key={item.path}>{item.name}<button type="button" onClick={() => setEditingAttachments(current => current.filter(file => file.path !== item.path))} title="Bỏ tệp này"><X size={13}/></button></span>)}</div>
                  </div>}
                  <label className="club-file-label"><ImagePlus size={16}/> Chọn ảnh / tệp<input type="file" multiple accept="image/*,video/*,.pdf" onChange={event => setFormulaFiles(current => [...current, ...Array.from(event.target.files ?? [])])}/><small>{formulaFiles.length ? formulaFiles.map(file => file.name).join(", ") : "Có thể chọn ảnh, video hoặc PDF."}</small></label>
                  <div className="guide-paste-zone" tabIndex={0} onPaste={handleFormulaPaste}>
                    <ImagePlus size={20}/><strong>Dán ảnh trực tiếp tại đây</strong><span>Nhấp vào khung này rồi nhấn Ctrl + V để dán ảnh chụp màn hình hoặc ảnh đã sao chép.</span>
                    <small>{formulaFiles.filter(file => file.type.startsWith("image/")).length} ảnh đang chờ tải lên</small>
                  </div>
                  {formulaFiles.length > 0 && <div className="guide-pending-files">{formulaFiles.map((file,index) => <span key={file.name+"-"+index}>{file.name}<button type="button" onClick={() => setFormulaFiles(current => current.filter((_,fileIndex) => fileIndex !== index))}><X size={13}/></button></span>)}</div>}
                  <button className="primary" type="submit" disabled={formulaBusy || !formulaTitle.trim() || !formulaAlgorithm.trim()}>
                    {formulaBusy ? <LoaderCircle className="auth-spin" size={16}/> : editingFormulaId ? <Save size={16}/> : <Plus size={16}/>}
                    {editingFormulaId ? "Lưu chỉnh sửa" : "Đăng công thức"}
                  </button>
                </form>
              </section>}
            </section>
          ) : (
            <div className="guide-method-grid">
              {methods.map(method => {
                const methodSteps = topLevelSteps.filter(step => step.method_id === method.id).sort((a,b) => a.sort_order-b.sort_order);
                return <section className="panel guide-method" key={method.id}>
                  <h2>{method.name}</h2>{method.description && <p>{method.description}</p>}
                  <div className="guide-step-list">
                    {methodSteps.map(step => (
                      <button key={step.id} onClick={() => setSelected(step)}>{step.name}<span>→</span></button>
                    ))}
                    {methodSteps.length === 0 && <small className="muted">Chưa có bước giải.</small>}
                  </div>
                </section>;
              })}
              {methods.length === 0 && <div className="panel guide-empty"><strong>Chưa có phương pháp giải</strong><p>Danh mục phương pháp sẽ hiển thị sau khi được thiết lập.</p></div>}
            </div>
          )}
      </div>
    </main>
  );
}
