import { FormEvent, useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

type Student = {
  id: string;
  course: string;
  session: string;
  year: string;
  name: string;
  fatherName: string;
  roll: string;
  registration: string;
};

type MarkEntry = { studentId: string; marks: number };

type MarkSheet = {
  id: string;
  course: string;
  session: string;
  year: string;
  subject: string;
  entries: MarkEntry[];
  updatedAt: string;
};

type PublishedSubjectResult = { subject: string; marks: number | null; gradePoint: number; grade: string };

type PublishedStudentResult = {
  studentId: string;
  name: string;
  fatherName: string;
  roll: string;
  registration: string;
  cgpa: number;
  subjectResults: PublishedSubjectResult[];
};

type PublishedResult = {
  id: string;
  course: string;
  session: string;
  year: string;
  publishedAt: string;
  students: PublishedStudentResult[];
};

type Filters = { course: string; session: string; year: string };

const STORAGE_KEYS = {
  students: "zoology_students",
  marks: "zoology_marks",
  published: "zoology_published",
  auth: "zoology_admin_auth"
};

const ADMIN_USER = "admin";
const ADMIN_PASSWORD = "zoo@123";

const COURSE_DATA: Record<string, Record<string, string[]>> = {
  "Honours (BSc)": {
    "1st Year": ["Zoology-I", "Zoology-II", "Chemistry-I", "Chemistry-II", "English"],
    "2nd Year": ["Zoology-III", "Zoology-IV", "Botany-I", "Botany-II", "English"],
    "3rd Year": ["Zoology-V", "Zoology-VI", "Chemistry-III", "Chemistry-IV", "English"],
    "4th Year": ["Zoology-VII", "Zoology-VIII", "Botany-III", "Botany-IV", "English"]
  },
  "Masters (MSc)": {
    "1st Year": ["Zoology Paper-I", "Zoology Paper-II", "Zoology Paper-III", "Zoology Paper-IV", "Zoology Paper-V", "Zoology Paper-VI"]
  },
  "Degree (Pass)": {
    "1st Year": ["Zoology-I", "Chemistry-I", "English"],
    "2nd Year": ["Zoology-II", "Chemistry-II", "English"],
    "3rd Year": ["Zoology-III", "Chemistry-III", "English"]
  }
};

const SESSION_OPTIONS = ["2024-2025", "2025-2026", "2026-2027"];

const YEAR_OPTIONS: Record<string, string[]> = {
  "Honours (BSc)": ["1st Year", "2nd Year", "3rd Year", "4th Year"],
  "Masters (MSc)": ["1st Year"],
  "Degree (Pass)": ["1st Year", "2nd Year", "3rd Year"]
};

const gradeFromMarks = (marks: number): { gradePoint: number; grade: string } => {
  if (marks >= 80) return { gradePoint: 4.0, grade: "A+" };
  if (marks >= 75) return { gradePoint: 3.75, grade: "A" };
  if (marks >= 70) return { gradePoint: 3.5, grade: "A-" };
  if (marks >= 65) return { gradePoint: 3.25, grade: "B+" };
  if (marks >= 60) return { gradePoint: 3.0, grade: "B" };
  if (marks >= 55) return { gradePoint: 2.75, grade: "B-" };
  if (marks >= 50) return { gradePoint: 2.5, grade: "C+" };
  if (marks >= 45) return { gradePoint: 2.25, grade: "C" };
  if (marks >= 40) return { gradePoint: 2.0, grade: "D" };
  return { gradePoint: 0.0, grade: "F" };
};

const readStorage = <T,>(key: string, fallback: T): T => {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
};

const nextSerial = (list: string[]): string => {
  const max = list.reduce((acc, v) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 0);
  return String(max + 1).padStart(3, "0");
};

export default function App() {
  const [students, setStudents] = useState<Student[]>(() => readStorage<Student[]>(STORAGE_KEYS.students, []));
  const [marksheets, setMarksheets] = useState<MarkSheet[]>(() => readStorage<MarkSheet[]>(STORAGE_KEYS.marks, []));
  const [published, setPublished] = useState<PublishedResult[]>(() => readStorage<PublishedResult[]>(STORAGE_KEYS.published, []));
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => readStorage<boolean>(STORAGE_KEYS.auth, false));

  const [activePanel, setActivePanel] = useState<"public" | "login" | "admin">("public");
  const [adminTab, setAdminTab] = useState<"dashboard" | "studentEntry" | "savedStudents" | "marksEntry" | "savedResults">("dashboard");

  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [loginError, setLoginError] = useState("");

  const [studentFilters, setStudentFilters] = useState<Filters>({ course: "", session: "", year: "" });
  const [studentSearch, setStudentSearch] = useState<Filters>({ course: "", session: "", year: "" });
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState({ course: "", session: "", year: "", name: "", fatherName: "" });
  const [studentMessage, setStudentMessage] = useState("");

  const [marksForm, setMarksForm] = useState({ course: "", session: "", year: "", subject: "" });
  const [marksSearch, setMarksSearch] = useState({ course: "", session: "", year: "", subject: "" });
  const [markInputs, setMarkInputs] = useState<Record<string, string>>({});
  const [editingSheetId, setEditingSheetId] = useState<string | null>(null);
  const [marksMessage, setMarksMessage] = useState("");

  const [resultQuery, setResultQuery] = useState({ course: "", session: "", year: "", roll: "", registration: "" });
  const [searchedResult, setSearchedResult] = useState<{ cohort: PublishedResult; student: PublishedStudentResult } | null>(null);
  const [publicMessage, setPublicMessage] = useState("");

  useEffect(() => { localStorage.setItem(STORAGE_KEYS.students, JSON.stringify(students)); }, [students]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.marks, JSON.stringify(marksheets)); }, [marksheets]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.published, JSON.stringify(published)); }, [published]);
  useEffect(() => { localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(isLoggedIn)); }, [isLoggedIn]);

  const yearsForCourse = useMemo(() => YEAR_OPTIONS[studentForm.course] ?? [], [studentForm.course]);
  const marksYears = useMemo(() => YEAR_OPTIONS[marksForm.course] ?? [], [marksForm.course]);
  const marksSubjects = useMemo(() => marksForm.course && marksForm.year ? (COURSE_DATA[marksForm.course]?.[marksForm.year] ?? []) : [], [marksForm.course, marksForm.year]);

  const cohortStudents = useMemo(() =>
    students.filter(s => s.course === marksForm.course && s.session === marksForm.session && s.year === marksForm.year),
    [marksForm.course, marksForm.session, marksForm.year, students]
  );

  const filteredStudents = useMemo(() =>
    students.filter(s =>
      (!studentSearch.course || s.course === studentSearch.course) &&
      (!studentSearch.session || s.session === studentSearch.session) &&
      (!studentSearch.year || s.year === studentSearch.year)
    ), [studentSearch, students]);

  const filteredSheets = useMemo(() =>
    marksheets.filter(sh =>
      (!marksSearch.course || sh.course === marksSearch.course) &&
      (!marksSearch.session || sh.session === marksSearch.session) &&
      (!marksSearch.year || sh.year === marksSearch.year) &&
      (!marksSearch.subject || sh.subject === marksSearch.subject)
    ), [marksSearch, marksheets]);

  const handleAdminLogin = (e: FormEvent) => {
    e.preventDefault();
    if (loginForm.username === ADMIN_USER && loginForm.password === ADMIN_PASSWORD) {
      setIsLoggedIn(true);
      setActivePanel("admin");
      setLoginError("");
    } else {
      setLoginError("Invalid username or password");
    }
  };

  const resetStudentForm = () => {
    setStudentForm({ course: "", session: "", year: "", name: "", fatherName: "" });
    setEditingStudentId(null);
  };

  const handleStudentSave = (e: FormEvent) => {
    e.preventDefault();
    if (!studentForm.course || !studentForm.session || !studentForm.year || !studentForm.name || !studentForm.fatherName) {
      setStudentMessage("All fields are required");
      return;
    }
    if (editingStudentId) {
      setStudents(prev => prev.map(item =>
        item.id === editingStudentId ? { ...item, ...studentForm } : item
      ));
      setStudentMessage("Student updated successfully ✓");
      resetStudentForm();
      return;
    }
    const inCohort = students.filter(s => s.course === studentForm.course && s.session === studentForm.session && s.year === studentForm.year);
    const roll = nextSerial(inCohort.map(s => s.roll));
    const reg = `${studentForm.session.replace("-", "")}${studentForm.year[0]}${roll}`;
    setStudents(prev => [...prev, { id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, ...studentForm, roll, registration: reg }]);
    setStudentMessage("Student saved! Roll & Registration auto-generated ✓");
    resetStudentForm();
  };

  const handleStudentEdit = (s: Student) => {
    setEditingStudentId(s.id);
    setStudentForm({ course: s.course, session: s.session, year: s.year, name: s.name, fatherName: s.fatherName });
    setAdminTab("studentEntry");
    setStudentMessage("Editing student...");
  };

  const handleStudentDelete = (id: string) => {
    if (!confirm("Delete this student?")) return;
    setStudents(prev => prev.filter(s => s.id !== id));
    setMarksheets(prev => prev.map(sh => ({ ...sh, entries: sh.entries.filter(e => e.studentId !== id) })).filter(sh => sh.entries.length > 0));
    setPublished(prev => prev.map(p => ({ ...p, students: p.students.filter(s => s.studentId !== id) })).filter(p => p.students.length > 0));
  };

  const hydrateMarksForEdit = (sheet: MarkSheet) => {
    const next: Record<string, string> = {};
    sheet.entries.forEach(e => { next[e.studentId] = String(e.marks); });
    setMarkInputs(next);
  };

  useEffect(() => {
    if (!marksForm.course || !marksForm.session || !marksForm.year || !marksForm.subject || editingSheetId) return;
    const existing = marksheets.find(sh =>
      sh.course === marksForm.course && sh.session === marksForm.session && sh.year === marksForm.year && sh.subject === marksForm.subject
    );
    if (existing) { hydrateMarksForEdit(existing); } else { setMarkInputs({}); }
  }, [editingSheetId, marksForm.course, marksForm.session, marksForm.year, marksForm.subject]);

  const handleSaveMarks = (e: FormEvent) => {
    e.preventDefault();
    if (!marksForm.course || !marksForm.session || !marksForm.year || !marksForm.subject) {
      setMarksMessage("Complete all selections first");
      return;
    }
    const entries: MarkEntry[] = cohortStudents
      .map(s => ({ studentId: s.id, marks: Number(markInputs[s.id] ?? "") }))
      .filter(e => Number.isFinite(e.marks) && e.marks >= 0 && e.marks <= 100);
    if (entries.length === 0) { setMarksMessage("No valid marks entered"); return; }
    const payload: MarkSheet = { id: editingSheetId ?? `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, ...marksForm, entries, updatedAt: new Date().toISOString() };
    setMarksheets(prev => {
      const idx = prev.findIndex(sh => sh.id === payload.id || (sh.course === payload.course && sh.session === payload.session && sh.year === payload.year && sh.subject === payload.subject));
      if (idx >= 0) { const n = [...prev]; n[idx] = payload; return n; }
      return [...prev, payload];
    });
    setEditingSheetId(null);
    setMarksMessage("Marks saved in Saved Result Portal ✓");
  };

  const handleSheetEdit = (sh: MarkSheet) => {
    setMarksForm({ course: sh.course, session: sh.session, year: sh.year, subject: sh.subject });
    setEditingSheetId(sh.id);
    hydrateMarksForEdit(sh);
    setAdminTab("marksEntry");
    setMarksMessage("Editing marks sheet...");
  };

  const handleSheetDelete = (id: string) => {
    if (!confirm("Delete this marks sheet?")) return;
    setMarksheets(prev => prev.filter(sh => sh.id !== id));
  };

  const publishCohortResults = (course: string, session: string, year: string) => {
    const cohort = students.filter(s => s.course === course && s.session === session && s.year === year);
    const sheets = marksheets.filter(sh => sh.course === course && sh.session === session && sh.year === year);
    if (cohort.length === 0 || sheets.length === 0) { setMarksMessage("No students or marks available"); return; }
    const compiled: PublishedStudentResult[] = cohort.map(student => {
      const subjectResults = sheets.map(sh => {
        const mark = sh.entries.find(e => e.studentId === student.id)?.marks;
        if (typeof mark !== "number") return { subject: sh.subject, marks: null, gradePoint: 0, grade: "N/A" };
        const gd = gradeFromMarks(mark);
        return { subject: sh.subject, marks: mark, gradePoint: gd.gradePoint, grade: gd.grade };
      });
      const total = subjectResults.reduce((s, r) => s + r.gradePoint, 0);
      return { studentId: student.id, name: student.name, fatherName: student.fatherName, roll: student.roll, registration: student.registration, cgpa: Number((total / Math.max(subjectResults.length, 1)).toFixed(2)), subjectResults };
    });
    const payload: PublishedResult = { id: `${course}_${session}_${year}`, course, session, year, publishedAt: new Date().toISOString(), students: compiled };
    setPublished(prev => { const idx = prev.findIndex(p => p.id === payload.id); if (idx >= 0) { const n = [...prev]; n[idx] = payload; return n; } return [...prev, payload]; });
    setMarksMessage("Result published online ✓");
  };

  const handlePublicSearch = (e: FormEvent) => {
    e.preventDefault();
    const cohort = published.find(p => p.course === resultQuery.course && p.session === resultQuery.session && p.year === resultQuery.year);
    if (!cohort) { setSearchedResult(null); setPublicMessage("No published result for this selection"); return; }
    const student = cohort.students.find(s => s.roll === resultQuery.roll.trim() && s.registration === resultQuery.registration.trim());
    if (!student) { setSearchedResult(null); setPublicMessage("Roll or Registration did not match"); return; }
    setSearchedResult({ cohort, student });
    setPublicMessage("");
  };

  const downloadResultPdf = (data: { cohort: PublishedResult; student: PublishedStudentResult }) => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("Satkhira Govt. College", 105, 18, { align: "center" });
    doc.setFontSize(13);
    doc.text("Department of Zoology", 105, 26, { align: "center" });
    doc.setFontSize(10);
    doc.text(`Course: ${data.cohort.course} | Session: ${data.cohort.session} | Year: ${data.cohort.year}`, 14, 36);
    doc.text(`Student: ${data.student.name}`, 14, 43);
    doc.text(`Father: ${data.student.fatherName}`, 14, 49);
    doc.text(`Roll: ${data.student.roll}  |  Registration: ${data.student.registration}`, 14, 55);
    autoTable(doc, {
      startY: 62, head: [["Subject", "Marks", "Grade", "Grade Point"]],
      body: data.student.subjectResults.map(r => [r.subject, r.marks === null ? "N/A" : String(r.marks), r.grade, r.gradePoint.toFixed(2)])
    });
    const fy = (doc as any).lastAutoTable?.finalY ?? 62;
    doc.setFontSize(13);
    doc.text(`CGPA: ${data.student.cgpa.toFixed(2)}`, 14, fy + 10);
    doc.save(`Result_${data.student.roll}.pdf`);
  };

  const selectCls = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition-all focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100";
  const inputCls = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition-all focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100";
  const btnPrimary = "rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-emerald-700 hover:shadow active:scale-[0.98]";
  const btnSecondary = "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-all hover:bg-slate-50";
  const cardCls = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-slate-100 text-slate-900">

      {/* ========== PUBLIC PANEL ========== */}
      {activePanel === "public" && (
        <>
          {/* Hero */}
          <header className="relative overflow-hidden bg-gradient-to-br from-emerald-900 via-emerald-800 to-green-900">
            <div className="absolute inset-0 opacity-10">
              <div className="absolute -top-24 -left-24 h-96 w-96 rounded-full bg-emerald-400 blur-3xl"></div>
              <div className="absolute -bottom-24 -right-24 h-96 w-96 rounded-full bg-teal-400 blur-3xl"></div>
            </div>
            <div className="relative mx-auto flex min-h-[70vh] max-w-7xl flex-col items-center justify-center px-4 py-16 text-center sm:px-6 lg:px-8">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 backdrop-blur">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="text-xs font-medium tracking-wide text-emerald-200 uppercase">National University Bangladesh</span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl animate-fade-in-up">
                Satkhira Govt. College
              </h1>
              <p className="mt-2 text-lg font-medium text-emerald-200 animate-fade-in-up" style={{ animationDelay: "0.1s" }}>
                Department of Zoology
              </p>
              <p className="mt-1 text-sm text-emerald-300/80 animate-fade-in-up" style={{ animationDelay: "0.2s" }}>
                Online Result Publishing System
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3 animate-fade-in-up" style={{ animationDelay: "0.3s" }}>
                <button onClick={() => setActivePanel(isLoggedIn ? "admin" : "login")} className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-emerald-800 shadow-lg transition-all hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.98]">
                  🔐 Admin Panel
                </button>
                <a href="#search" className="rounded-xl border-2 border-white/40 px-6 py-3 text-sm font-semibold text-white backdrop-blur transition-all hover:bg-white/10">
                  📋 Search Result
                </a>
              </div>
            </div>
          </header>

          {/* Search */}
          <main id="search" className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
            <section className={cardCls}>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-lg"></div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Main Result Search</h2>
                  <p className="text-xs text-slate-500">Select your details and find your result</p>
                </div>
              </div>
              <form onSubmit={handlePublicSearch} className="mt-5 space-y-3">
                <select required value={resultQuery.course} onChange={e => setResultQuery(p => ({ ...p, course: e.target.value }))} className={selectCls}>
                  <option value="">— Select Course —</option>
                  {Object.keys(COURSE_DATA).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <select required value={resultQuery.session} onChange={e => setResultQuery(p => ({ ...p, session: e.target.value }))} className={selectCls}>
                  <option value="">— Select Session —</option>
                  {SESSION_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
                <select required value={resultQuery.year} onChange={e => setResultQuery(p => ({ ...p, year: e.target.value }))} className={selectCls}>
                  <option value="">— Select Year —</option>
                  {(resultQuery.course ? (YEAR_OPTIONS[resultQuery.course] ?? []) : []).map(y => <option key={y} value={y}>{y}</option>)}
                </select>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input required value={resultQuery.roll} onChange={e => setResultQuery(p => ({ ...p, roll: e.target.value }))} placeholder="Roll Number" className={inputCls} />
                  <input required value={resultQuery.registration} onChange={e => setResultQuery(p => ({ ...p, registration: e.target.value }))} placeholder="Registration No." className={inputCls} />
                </div>
                <button type="submit" className={`${btnPrimary} w-full text-base py-3`}>🔎 Search Result</button>
              </form>
              {publicMessage && <p className="mt-3 text-center text-sm font-medium text-rose-500 animate-fade-in">{publicMessage}</p>}
            </section>

            {searchedResult && (
              <section className={`${cardCls} mt-5 animate-fade-in-up`}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">📄 Published Result</h3>
                    <p className="text-sm text-slate-600">{searchedResult.student.name} | Roll: {searchedResult.student.roll}</p>
                  </div>
                  <button onClick={() => downloadResultPdf(searchedResult)} className="rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-semibold text-white shadow transition-all hover:shadow-lg active:scale-[0.98]">
                    📥 Download PDF
                  </button>
                </div>
                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="min-w-full text-left text-sm">
                    <thead>
                      <tr className="bg-slate-50 text-slate-600">
                        <th className="px-4 py-3 font-semibold">Subject</th>
                        <th className="px-4 py-3 font-semibold text-center">Marks</th>
                        <th className="px-4 py-3 font-semibold text-center">Grade</th>
                        <th className="px-4 py-3 font-semibold text-center">GP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {searchedResult.student.subjectResults.map((r, i) => (
                        <tr key={r.subject} className={`border-t border-slate-100 ${i % 2 === 0 ? "bg-white" : "bg-slate-50/50"} transition-colors`}>
                          <td className="px-4 py-2.5 font-medium text-slate-800">{r.subject}</td>
                          <td className="px-4 py-2.5 text-center">{r.marks === null ? "—" : r.marks}</td>
                          <td className={`px-4 py-2.5 text-center font-semibold ${r.grade === "F" ? "text-rose-500" : r.grade.startsWith("A") ? "text-emerald-600" : "text-slate-700"}`}>{r.grade}</td>
                          <td className="px-4 py-2.5 text-center text-slate-600">{r.gradePoint.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-4 flex items-center justify-between rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 px-5 py-3">
                  <span className="text-sm font-medium text-emerald-800">Cumulative Grade Point Average</span>
                  <span className="text-2xl font-bold text-emerald-700">{searchedResult.student.cgpa.toFixed(2)}</span>
                </div>
              </section>
            )}
          </main>
        </>
      )}

      {/* ========== LOGIN PANEL ========== */}
      {activePanel === "login" && (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-900 via-emerald-800 to-green-900 px-4">
          <form onSubmit={handleAdminLogin} className="w-full max-w-sm rounded-2xl border border-white/10 bg-white/10 p-6 shadow-2xl backdrop-blur-xl animate-fade-in-up sm:p-8">
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-2xl"></div>
              <h2 className="mt-4 text-xl font-bold text-white">Admin Login</h2>
              <p className="mt-1 text-sm text-emerald-200/70">Authorized personnel only</p>
            </div>
            <div className="mt-5 space-y-3">
              <input required value={loginForm.username} onChange={e => setLoginForm(p => ({ ...p, username: e.target.value }))} placeholder="Username" className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white placeholder-emerald-200/40 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20" />
              <input required type="password" value={loginForm.password} onChange={e => setLoginForm(p => ({ ...p, password: e.target.value }))} placeholder="Password" className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white placeholder-emerald-200/40 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20" />
            </div>
            {loginError && <p className="mt-3 text-center text-sm text-rose-300 animate-fade-in">{loginError}</p>}
            <div className="mt-5 flex gap-3">
              <button type="submit" className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-sm font-semibold text-white transition-all hover:bg-emerald-600 active:scale-[0.98]">Login →</button>
              <button type="button" onClick={() => setActivePanel("public")} className="rounded-xl border border-white/20 px-4 py-2.5 text-sm font-medium text-emerald-200 transition-all hover:bg-white/10">Back</button>
            </div>
            <p className="mt-5 text-center text-xs text-emerald-300/50">Demo: admin / zoo@123</p>
          </form>
        </div>
      )}

      {/* ========== ADMIN PANEL ========== */}
      {activePanel === "admin" && isLoggedIn && (
        <>
          {/* Admin Header */}
          <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 shadow-sm backdrop-blur">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">Admin Panel</p>
                <h2 className="text-base font-bold text-slate-900">Satkhira Govt. College — Zoology</h2>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setActivePanel("public")} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50">🌐 Public Site</button>
                <button onClick={() => { setIsLoggedIn(false); setActivePanel("login"); }} className="rounded-lg bg-rose-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-rose-600">Logout</button>
              </div>
            </div>
          </div>

          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[220px_1fr]">
            {/* Sidebar */}
            <nav className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
              {[
                ["dashboard", "📊 Dashboard"],
                ["studentEntry", "👨‍🎓 Student Entry"],
                ["savedStudents", "📂 Saved Students"],
                ["marksEntry", " Marks Entry"],
                ["savedResults", " Saved Results"]
              ].map(([k, l]) => (
                <button key={k} onClick={() => setAdminTab(k as any)}
                  className={`mb-1 w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-all ${adminTab === k ? "bg-emerald-600 text-white shadow" : "text-slate-700 hover:bg-slate-50"}`}>
                  {l}
                </button>
              ))}
            </nav>

            {/* Content */}
            <div className={cardCls}>
              {/* Dashboard */}
              {adminTab === "dashboard" && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-lg">📊</div>
                    <div><h3 className="text-xl font-bold text-slate-900">Dashboard</h3><p className="text-xs text-slate-500">Overview of your department data</p></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white p-4">
                      <p className="text-xs uppercase tracking-wider text-emerald-600">Students</p>
                      <p className="mt-1 text-3xl font-bold text-emerald-700">{students.length}</p>
                    </div>
                    <div className="rounded-xl border border-teal-200 bg-gradient-to-br from-teal-50 to-white p-4">
                      <p className="text-xs uppercase tracking-wider text-teal-600">Saved Sheets</p>
                      <p className="mt-1 text-3xl font-bold text-teal-700">{marksheets.length}</p>
                    </div>
                    <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-white p-4">
                      <p className="text-xs uppercase tracking-wider text-blue-600">Published</p>
                      <p className="mt-1 text-3xl font-bold text-blue-700">{published.length}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Student Entry */}
              {adminTab === "studentEntry" && (
                <form onSubmit={handleStudentSave} className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-lg">👨‍🎓</div>
                    <div><h3 className="text-xl font-bold text-slate-900">Student Data Entry</h3><p className="text-xs text-slate-500">Add new students to the system</p></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <select required value={studentForm.course} onChange={e => setStudentForm(p => ({ ...p, course: e.target.value, year: "" }))} className={selectCls}>
                      <option value="">— Select Course —</option>
                      {Object.keys(COURSE_DATA).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select required value={studentForm.session} onChange={e => setStudentForm(p => ({ ...p, session: e.target.value }))} className={selectCls}>
                      <option value="">— Select Session —</option>
                      {SESSION_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select required value={studentForm.year} onChange={e => setStudentForm(p => ({ ...p, year: e.target.value }))} className={selectCls}>
                      <option value="">— Select Year —</option>
                      {yearsForCourse.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <input required value={studentForm.name} onChange={e => setStudentForm(p => ({ ...p, name: e.target.value }))} placeholder="Student Name" className={inputCls} />
                    <input required value={studentForm.fatherName} onChange={e => setStudentForm(p => ({ ...p, fatherName: e.target.value }))} placeholder="Father's Name" className={inputCls} />
                  </div>
                  {studentMessage && <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-700">{studentMessage}</p>}
                  <div className="flex gap-3">
                    <button type="submit" className={btnPrimary}>{editingStudentId ? "️ Update Student" : "💾 Save Student"}</button>
                    {editingStudentId && <button type="button" onClick={resetStudentForm} className={btnSecondary}>Cancel</button>}
                  </div>
                </form>
              )}

              {/* Saved Students */}
              {adminTab === "savedStudents" && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-lg">📂</div>
                    <div><h3 className="text-xl font-bold text-slate-900">Saved Student Portal</h3><p className="text-xs text-slate-500">Search, edit, or delete student records</p></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <select value={studentFilters.course} onChange={e => setStudentFilters(p => ({ ...p, course: e.target.value }))} className={selectCls}>
                      <option value="">All Courses</option>
                      {Object.keys(COURSE_DATA).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={studentFilters.session} onChange={e => setStudentFilters(p => ({ ...p, session: e.target.value }))} className={selectCls}>
                      <option value="">All Sessions</option>
                      {SESSION_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select value={studentFilters.year} onChange={e => setStudentFilters(p => ({ ...p, year: e.target.value }))} className={selectCls}>
                      <option value="">All Years</option>
                      {(studentFilters.course ? (YEAR_OPTIONS[studentFilters.course] ?? []) : []).map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <button onClick={() => setStudentSearch(studentFilters)} className={btnPrimary}>🔍 Search</button>
                  </div>
                  {filteredStudents.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="min-w-full text-left text-sm">
                        <thead>
                          <tr className="bg-slate-50 text-slate-600">
                            <th className="px-3 py-2.5 font-semibold">Name</th>
                            <th className="px-3 py-2.5 font-semibold">Father</th>
                            <th className="px-3 py-2.5 font-semibold">Roll</th>
                            <th className="px-3 py-2.5 font-semibold">Reg</th>
                            <th className="px-3 py-2.5 font-semibold text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStudents.map((s, i) => (
                            <tr key={s.id} className={`border-t border-slate-100 ${i % 2 === 0 ? "bg-white" : "bg-slate-50/50"}`}>
                              <td className="px-3 py-2.5 font-medium">{s.name}</td>
                              <td className="px-3 py-2.5 text-slate-500">{s.fatherName}</td>
                              <td className="px-3 py-2.5">{s.roll}</td>
                              <td className="px-3 py-2.5 text-slate-500">{s.registration}</td>
                              <td className="px-3 py-2.5 text-center">
                                <div className="flex justify-center gap-1">
                                  <button onClick={() => handleStudentEdit(s)} className="rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-amber-700 transition hover:bg-amber-100">✏️ Edit</button>
                                  <button onClick={() => handleStudentDelete(s.id)} className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-xs text-rose-700 transition hover:bg-rose-100">️ Delete</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-8 text-center text-sm text-slate-400">No students found. Adjust filters or add new students.</p>}
                </div>
              )}

              {/* Marks Entry */}
              {adminTab === "marksEntry" && (
                <form onSubmit={handleSaveMarks} className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-lg">📝</div>
                    <div><h3 className="text-xl font-bold text-slate-900">Marks Entry</h3><p className="text-xs text-slate-500">Enter subject-wise marks for students</p></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <select required value={marksForm.course} onChange={e => setMarksForm({ course: e.target.value, session: marksForm.session, year: "", subject: "" })} className={selectCls}>
                      <option value="">— Course —</option>
                      {Object.keys(COURSE_DATA).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select required value={marksForm.session} onChange={e => setMarksForm(p => ({ ...p, session: e.target.value }))} className={selectCls}>
                      <option value="">— Session —</option>
                      {SESSION_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select required value={marksForm.year} onChange={e => setMarksForm(p => ({ ...p, year: e.target.value, subject: "" }))} className={selectCls}>
                      <option value="">— Year —</option>
                      {marksYears.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <select required value={marksForm.subject} onChange={e => setMarksForm(p => ({ ...p, subject: e.target.value }))} className={selectCls}>
                      <option value="">— Subject —</option>
                      {marksSubjects.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  {cohortStudents.length > 0 ? (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="min-w-full text-left text-sm">
                        <thead><tr className="bg-slate-50 text-slate-600"><th className="px-3 py-2.5">Student</th><th className="px-3 py-2.5">Roll</th><th className="px-3 py-2.5">Reg</th><th className="px-3 py-2.5">Marks</th></tr></thead>
                        <tbody>
                          {cohortStudents.map(s => (
                            <tr key={s.id} className="border-t border-slate-100">
                              <td className="px-3 py-2 font-medium">{s.name}</td>
                              <td className="px-3 py-2 text-slate-500">{s.roll}</td>
                              <td className="px-3 py-2 text-slate-500">{s.registration}</td>
                              <td className="px-3 py-2">
                                <input type="number" min={0} max={100} value={markInputs[s.id] ?? ""} onChange={e => setMarkInputs(p => ({ ...p, [s.id]: e.target.value }))} className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-sm outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-200" />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : cohortStudents.length === 0 && marksForm.subject && <p className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-6 text-center text-sm text-slate-400">No students found for this selection. Add students first.</p>}
                  {marksMessage && <p className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-sm text-blue-700">{marksMessage}</p>}
                  <button type="submit" className={btnPrimary}>{editingSheetId ? "✏️ Update Marks" : "💾 Save Marks"}</button>
                </form>
              )}

              {/* Saved Results */}
              {adminTab === "savedResults" && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-lg">📦</div>
                    <div><h3 className="text-xl font-bold text-slate-900">Saved Result Portal</h3><p className="text-xs text-slate-500">Manage and publish results online</p></div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <select value={marksSearch.course} onChange={e => setMarksSearch(p => ({ ...p, course: e.target.value }))} className={selectCls}>
                      <option value="">All Courses</option>
                      {Object.keys(COURSE_DATA).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={marksSearch.session} onChange={e => setMarksSearch(p => ({ ...p, session: e.target.value }))} className={selectCls}>
                      <option value="">All Sessions</option>
                      {SESSION_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select value={marksSearch.year} onChange={e => setMarksSearch(p => ({ ...p, year: e.target.value }))} className={selectCls}>
                      <option value="">All Years</option>
                      {(marksSearch.course ? (YEAR_OPTIONS[marksSearch.course] ?? []) : []).map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <input placeholder="Subject (optional)" value={marksSearch.subject} onChange={e => setMarksSearch(p => ({ ...p, subject: e.target.value }))} className={inputCls} />
                    <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-center text-xs text-slate-500">{filteredSheets.length} sheets</div>
                  </div>
                  {filteredSheets.length > 0 ? filteredSheets.map(sh => (
                    <div key={sh.id} className="rounded-xl border border-slate-200 p-4 transition-all hover:border-slate-300">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-900">{sh.course}</p>
                          <p className="text-xs text-slate-500">{sh.session} | {sh.year} | {sh.subject}</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => handleSheetEdit(sh)} className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-700 transition hover:bg-amber-100">✏️ Edit</button>
                          <button onClick={() => handleSheetDelete(sh.id)} className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 transition hover:bg-rose-100">🗑️ Delete</button>
                          <button onClick={() => publishCohortResults(sh.course, sh.session, sh.year)} className="rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-1.5 text-xs font-bold text-white shadow transition hover:shadow-lg active:scale-[0.98]">🚀 Publish Online</button>
                        </div>
                      </div>
                      <div className="mt-3 overflow-x-auto">
                        <table className="min-w-full text-left text-xs">
                          <thead><tr className="border-b border-slate-200 text-slate-500"><th className="py-1">Student</th><th className="py-1">Roll</th><th className="py-1">Marks</th></tr></thead>
                          <tbody>
                            {sh.entries.map(e => { const st = students.find(s => s.id === e.studentId); return <tr key={e.studentId} className="border-b border-slate-100"><td className="py-1 font-medium">{st?.name ?? "Unknown"}</td><td className="py-1">{st?.roll ?? "-"}</td><td className="py-1">{e.marks}</td></tr>; })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )) : <p className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-8 text-center text-sm text-slate-400">No marks sheets found. Enter marks first.</p>}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
