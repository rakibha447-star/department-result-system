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

type MarkEntry = {
  studentId: string;
  marks: number;
};

type MarkSheet = {
  id: string;
  course: string;
  session: string;
  year: string;
  subject: string;
  entries: MarkEntry[];
  updatedAt: string;
};

type PublishedSubjectResult = {
  subject: string;
  marks: number | null;
  gradePoint: number;
  grade: string;
};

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

type Filters = {
  course: string;
  session: string;
  year: string;
};

const STORAGE_KEYS = {
  students: "dept_result_students",
  marks: "dept_result_marks",
  published: "dept_result_published",
  auth: "dept_result_admin_auth"
};

const ADMIN_USER = "admin";
const ADMIN_PASSWORD = "dept@123";

const COURSE_DATA: Record<string, Record<string, string[]>> = {
  "BSc in CSE": {
    "1st Year": ["Structured Programming", "Discrete Mathematics", "English Foundation", "Physics"],
    "2nd Year": ["Data Structure", "Digital Logic", "OOP", "Statistics"],
    "3rd Year": ["Algorithm", "Database Systems", "Computer Networks", "Operating Systems"],
    "4th Year": ["Software Engineering", "Artificial Intelligence", "Web Engineering", "Project & Viva"]
  },
  "BBA": {
    "1st Year": ["Principles of Management", "Business Mathematics", "Micro Economics", "Functional English"],
    "2nd Year": ["Accounting", "Marketing", "Macro Economics", "Business Communication"],
    "3rd Year": ["Finance", "Human Resource Management", "Production Management", "Business Law"],
    "4th Year": ["Strategic Management", "Entrepreneurship", "International Business", "Internship"]
  },
  "BA (Honours) English": {
    "1st Year": ["Poetry", "Drama", "Novel", "History of English Literature"],
    "2nd Year": ["Linguistics", "American Literature", "Prose", "Classics in Translation"],
    "3rd Year": ["Literary Criticism", "Research Methodology", "Modern Poetry", "Victorian Fiction"],
    "4th Year": ["Postcolonial Studies", "Translation Studies", "World Literature", "Thesis"]
  }
};

const SESSION_OPTIONS = ["2024-2025", "2025-2026", "2026-2027", "2027-2028"];

const gradeFromMarks = (marks: number): { gradePoint: number; grade: string } => {
  if (marks >= 80) return { gradePoint: 4, grade: "A+" };
  if (marks >= 75) return { gradePoint: 3.75, grade: "A" };
  if (marks >= 70) return { gradePoint: 3.5, grade: "A-" };
  if (marks >= 65) return { gradePoint: 3.25, grade: "B+" };
  if (marks >= 60) return { gradePoint: 3, grade: "B" };
  if (marks >= 55) return { gradePoint: 2.75, grade: "B-" };
  if (marks >= 50) return { gradePoint: 2.5, grade: "C+" };
  if (marks >= 45) return { gradePoint: 2.25, grade: "C" };
  if (marks >= 40) return { gradePoint: 2, grade: "D" };
  return { gradePoint: 0, grade: "F" };
};

const initialFilters: Filters = { course: "", session: "", year: "" };

const readStorage = <T,>(key: string, fallback: T): T => {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

const nextSerial = (list: string[]): string => {
  const max = list.reduce((acc, value) => {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? Math.max(acc, numeric) : acc;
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

  const [studentFilters, setStudentFilters] = useState<Filters>(initialFilters);
  const [studentSearch, setStudentSearch] = useState<Filters>(initialFilters);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState({
    course: "",
    session: "",
    year: "",
    name: "",
    fatherName: ""
  });
  const [studentMessage, setStudentMessage] = useState("");

  const [marksForm, setMarksForm] = useState({ course: "", session: "", year: "", subject: "" });
  const [marksSearch, setMarksSearch] = useState({ course: "", session: "", year: "", subject: "" });
  const [markInputs, setMarkInputs] = useState<Record<string, string>>({});
  const [editingSheetId, setEditingSheetId] = useState<string | null>(null);
  const [marksMessage, setMarksMessage] = useState("");

  const [resultQuery, setResultQuery] = useState({ course: "", session: "", year: "", roll: "", registration: "" });
  const [searchedResult, setSearchedResult] = useState<{ cohort: PublishedResult; student: PublishedStudentResult } | null>(null);
  const [publicMessage, setPublicMessage] = useState("");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.students, JSON.stringify(students));
  }, [students]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.marks, JSON.stringify(marksheets));
  }, [marksheets]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.published, JSON.stringify(published));
  }, [published]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(isLoggedIn));
  }, [isLoggedIn]);

  const yearsForCourse = useMemo(() => {
    if (!studentForm.course) return [];
    return Object.keys(COURSE_DATA[studentForm.course] ?? {});
  }, [studentForm.course]);

  const marksYears = useMemo(() => {
    if (!marksForm.course) return [];
    return Object.keys(COURSE_DATA[marksForm.course] ?? {});
  }, [marksForm.course]);

  const marksSubjects = useMemo(() => {
    if (!marksForm.course || !marksForm.year) return [];
    return COURSE_DATA[marksForm.course]?.[marksForm.year] ?? [];
  }, [marksForm.course, marksForm.year]);

  const cohortStudents = useMemo(() => {
    return students.filter(
      (student) =>
        student.course === marksForm.course && student.session === marksForm.session && student.year === marksForm.year
    );
  }, [marksForm.course, marksForm.session, marksForm.year, students]);

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      return (
        (!studentSearch.course || student.course === studentSearch.course) &&
        (!studentSearch.session || student.session === studentSearch.session) &&
        (!studentSearch.year || student.year === studentSearch.year)
      );
    });
  }, [studentSearch, students]);

  const filteredSheets = useMemo(() => {
    return marksheets.filter((sheet) => {
      return (
        (!marksSearch.course || sheet.course === marksSearch.course) &&
        (!marksSearch.session || sheet.session === marksSearch.session) &&
        (!marksSearch.year || sheet.year === marksSearch.year) &&
        (!marksSearch.subject || sheet.subject === marksSearch.subject)
      );
    });
  }, [marksSearch, marksheets]);

  const handleAdminLogin = (event: FormEvent) => {
    event.preventDefault();
    if (loginForm.username === ADMIN_USER && loginForm.password === ADMIN_PASSWORD) {
      setIsLoggedIn(true);
      setActivePanel("admin");
      setLoginError("");
      return;
    }
    setLoginError("Invalid username or password");
  };

  const resetStudentForm = () => {
    setStudentForm({ course: "", session: "", year: "", name: "", fatherName: "" });
    setEditingStudentId(null);
  };

  const handleStudentSave = (event: FormEvent) => {
    event.preventDefault();
    if (!studentForm.course || !studentForm.session || !studentForm.year || !studentForm.name || !studentForm.fatherName) {
      setStudentMessage("All student fields are required");
      return;
    }

    if (editingStudentId) {
      setStudents((prev) =>
        prev.map((item) =>
          item.id === editingStudentId
            ? {
                ...item,
                course: studentForm.course,
                session: studentForm.session,
                year: studentForm.year,
                name: studentForm.name,
                fatherName: studentForm.fatherName
              }
            : item
        )
      );
      setStudentMessage("Student updated successfully");
      resetStudentForm();
      return;
    }

    const inSameCohort = students.filter(
      (item) => item.course === studentForm.course && item.session === studentForm.session && item.year === studentForm.year
    );
    const roll = nextSerial(inSameCohort.map((item) => item.roll));
    const registration = `${studentForm.session.replace("-", "")}${studentForm.year.charAt(0)}${roll}`;

    const newStudent: Student = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      course: studentForm.course,
      session: studentForm.session,
      year: studentForm.year,
      name: studentForm.name,
      fatherName: studentForm.fatherName,
      roll,
      registration
    };
    setStudents((prev) => [...prev, newStudent]);
    setStudentMessage("Student saved. Roll and Registration generated automatically.");
    resetStudentForm();
  };

  const handleStudentEdit = (student: Student) => {
    setEditingStudentId(student.id);
    setStudentForm({
      course: student.course,
      session: student.session,
      year: student.year,
      name: student.name,
      fatherName: student.fatherName
    });
    setAdminTab("studentEntry");
    setStudentMessage("Editing selected student");
  };

  const handleStudentDelete = (studentId: string) => {
    setStudents((prev) => prev.filter((item) => item.id !== studentId));
    setMarksheets((prev) =>
      prev
        .map((sheet) => ({ ...sheet, entries: sheet.entries.filter((entry) => entry.studentId !== studentId) }))
        .filter((sheet) => sheet.entries.length > 0)
    );
    setPublished((prev) =>
      prev
        .map((result) => ({ ...result, students: result.students.filter((student) => student.studentId !== studentId) }))
        .filter((result) => result.students.length > 0)
    );
  };

  const hydrateMarksForEdit = (sheet: MarkSheet) => {
    const nextInputs: Record<string, string> = {};
    sheet.entries.forEach((entry) => {
      nextInputs[entry.studentId] = String(entry.marks);
    });
    setMarkInputs(nextInputs);
  };

  useEffect(() => {
    if (!marksForm.course || !marksForm.session || !marksForm.year || !marksForm.subject) {
      return;
    }
    if (editingSheetId) return;
    const existing = marksheets.find(
      (sheet) =>
        sheet.course === marksForm.course &&
        sheet.session === marksForm.session &&
        sheet.year === marksForm.year &&
        sheet.subject === marksForm.subject
    );
    if (existing) {
      hydrateMarksForEdit(existing);
      return;
    }
    setMarkInputs({});
  }, [editingSheetId, marksForm, marksheets]);

  const handleSaveMarks = (event: FormEvent) => {
    event.preventDefault();
    if (!marksForm.course || !marksForm.session || !marksForm.year || !marksForm.subject) {
      setMarksMessage("Complete course, session, year and subject first");
      return;
    }

    const entries: MarkEntry[] = cohortStudents
      .map((student) => ({ studentId: student.id, marks: Number(markInputs[student.id] ?? "") }))
      .filter((entry) => Number.isFinite(entry.marks) && entry.marks >= 0 && entry.marks <= 100);

    if (entries.length === 0) {
      setMarksMessage("No valid marks entered (0-100)");
      return;
    }

    const payload: MarkSheet = {
      id: editingSheetId ?? `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      course: marksForm.course,
      session: marksForm.session,
      year: marksForm.year,
      subject: marksForm.subject,
      entries,
      updatedAt: new Date().toISOString()
    };

    setMarksheets((prev) => {
      const duplicateIndex = prev.findIndex(
        (sheet) =>
          sheet.id === payload.id ||
          (sheet.course === payload.course &&
            sheet.session === payload.session &&
            sheet.year === payload.year &&
            sheet.subject === payload.subject)
      );
      if (duplicateIndex >= 0) {
        const next = [...prev];
        next[duplicateIndex] = payload;
        return next;
      }
      return [...prev, payload];
    });
    setEditingSheetId(null);
    setMarksMessage("Marks saved in Saved Result Portal");
  };

  const handleSheetEdit = (sheet: MarkSheet) => {
    setMarksForm({ course: sheet.course, session: sheet.session, year: sheet.year, subject: sheet.subject });
    setEditingSheetId(sheet.id);
    hydrateMarksForEdit(sheet);
    setAdminTab("marksEntry");
    setMarksMessage("Editing selected marks sheet");
  };

  const handleSheetDelete = (sheetId: string) => {
    setMarksheets((prev) => prev.filter((sheet) => sheet.id !== sheetId));
  };

  const publishCohortResults = (course: string, session: string, year: string) => {
    const cohort = students.filter(
      (student) => student.course === course && student.session === session && student.year === year
    );
    const cohortSheets = marksheets.filter(
      (sheet) => sheet.course === course && sheet.session === session && sheet.year === year
    );

    if (cohort.length === 0 || cohortSheets.length === 0) {
      setMarksMessage("No students or marks available for publishing");
      return;
    }

    const compiled: PublishedStudentResult[] = cohort.map((student) => {
      const subjectResults = cohortSheets.map((sheet) => {
        const mark = sheet.entries.find((entry) => entry.studentId === student.id)?.marks;
        if (typeof mark !== "number") {
          return { subject: sheet.subject, marks: null, gradePoint: 0, grade: "N/A" };
        }
        const gradeData = gradeFromMarks(mark);
        return { subject: sheet.subject, marks: mark, gradePoint: gradeData.gradePoint, grade: gradeData.grade };
      });
      const totalPoints = subjectResults.reduce((sum, result) => sum + result.gradePoint, 0);
      const cgpa = Number((totalPoints / Math.max(subjectResults.length, 1)).toFixed(2));
      return {
        studentId: student.id,
        name: student.name,
        fatherName: student.fatherName,
        roll: student.roll,
        registration: student.registration,
        cgpa,
        subjectResults
      };
    });

    const payload: PublishedResult = {
      id: `${course}_${session}_${year}`,
      course,
      session,
      year,
      publishedAt: new Date().toISOString(),
      students: compiled
    };

    setPublished((prev) => {
      const idx = prev.findIndex((item) => item.id === payload.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = payload;
        return next;
      }
      return [...prev, payload];
    });
    setMarksMessage("Result published online successfully");
  };

  const handlePublicSearch = (event: FormEvent) => {
    event.preventDefault();
    const cohort = published.find(
      (item) =>
        item.course === resultQuery.course && item.session === resultQuery.session && item.year === resultQuery.year
    );
    if (!cohort) {
      setSearchedResult(null);
      setPublicMessage("No published result found for selected cohort");
      return;
    }
    const student = cohort.students.find(
      (item) => item.roll === resultQuery.roll.trim() && item.registration === resultQuery.registration.trim()
    );
    if (!student) {
      setSearchedResult(null);
      setPublicMessage("Roll or Registration number did not match");
      return;
    }
    setSearchedResult({ cohort, student });
    setPublicMessage("");
  };

  const downloadResultPdf = (data: { cohort: PublishedResult; student: PublishedStudentResult }) => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text("Department Result Sheet", 14, 18);
    doc.setFontSize(11);
    doc.text(`Course: ${data.cohort.course}`, 14, 28);
    doc.text(`Session: ${data.cohort.session}`, 14, 34);
    doc.text(`Year: ${data.cohort.year}`, 14, 40);
    doc.text(`Student: ${data.student.name}`, 14, 46);
    doc.text(`Father: ${data.student.fatherName}`, 14, 52);
    doc.text(`Roll: ${data.student.roll} | Registration: ${data.student.registration}`, 14, 58);
    autoTable(doc, {
      startY: 66,
      head: [["Subject", "Marks", "Grade", "Grade Point"]],
      body: data.student.subjectResults.map((item) => [
        item.subject,
        item.marks === null ? "N/A" : String(item.marks),
        item.grade,
        item.gradePoint.toFixed(2)
      ])
    });
    const finalY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 66;
    doc.text(`CGPA: ${data.student.cgpa.toFixed(2)}`, 14, finalY + 12);
    doc.save(`result_${data.student.roll}.pdf`);
  };

  const adminHeader = (
    <div className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <div>
          <p className="text-sm font-semibold text-indigo-600">Department Result Admin</p>
          <h2 className="text-xl font-semibold text-slate-900">Control Panel</h2>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-50"
            onClick={() => {
              setActivePanel("public");
              setAdminTab("dashboard");
            }}
          >
            Public Site
          </button>
          <button
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-black"
            onClick={() => {
              setIsLoggedIn(false);
              setActivePanel("login");
            }}
          >
            Logout
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <style>{`
        @keyframes riseIn {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {activePanel === "public" && (
        <>
          <header className="relative isolate overflow-hidden">
            <img
              src="https://images.unsplash.com/photo-1519452575417-564c1401ecc0?auto=format&fit=crop&w=1800&q=80"
              alt="Campus"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-slate-950/65" />
            <div className="relative mx-auto flex min-h-[88vh] max-w-7xl flex-col justify-center px-4 py-20 sm:px-6 lg:px-8">
              <div style={{ animation: "riseIn 0.9s ease-out" }} className="max-w-3xl space-y-5">
                <p className="text-base font-semibold tracking-wide text-indigo-300">Department Examination Portal</p>
                <h1 className="text-4xl font-bold leading-tight text-white sm:text-5xl lg:text-6xl">
                  Department of Academic Results
                </h1>
                <p className="max-w-2xl text-base text-slate-200 sm:text-lg">
                  Professional result publishing system inspired by National University style. Search by course, session,
                  year, roll and registration to view subject-wise marks, grade and CGPA.
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => setActivePanel(isLoggedIn ? "admin" : "login")}
                    className="rounded-md bg-indigo-500 px-5 py-3 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-indigo-400"
                  >
                    Admin Panel
                  </button>
                  <a
                    href="#result-search"
                    className="rounded-md border border-white/60 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
                  >
                    Result Search
                  </a>
                </div>
              </div>
            </div>
          </header>

          <main id="result-search" className="mx-auto max-w-7xl space-y-8 px-4 py-14 sm:px-6 lg:px-8">
            <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <h2 className="text-2xl font-semibold text-slate-900">Main Result Search</h2>
              <p className="mt-1 text-sm text-slate-600">Fill all fields exactly as your admit information.</p>
              <form onSubmit={handlePublicSearch} className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <select
                  required
                  value={resultQuery.course}
                  onChange={(event) => setResultQuery((prev) => ({ ...prev, course: event.target.value }))}
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 transition focus:ring"
                >
                  <option value="">Select Course</option>
                  {Object.keys(COURSE_DATA).map((course) => (
                    <option key={course} value={course}>
                      {course}
                    </option>
                  ))}
                </select>
                <input
                  list="sessions"
                  required
                  value={resultQuery.session}
                  onChange={(event) => setResultQuery((prev) => ({ ...prev, session: event.target.value }))}
                  placeholder="Session (e.g. 2024-2025)"
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 transition focus:ring"
                />
                <select
                  required
                  value={resultQuery.year}
                  onChange={(event) => setResultQuery((prev) => ({ ...prev, year: event.target.value }))}
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 transition focus:ring"
                >
                  <option value="">Select Year</option>
                  {(resultQuery.course ? Object.keys(COURSE_DATA[resultQuery.course]) : []).map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={resultQuery.roll}
                  onChange={(event) => setResultQuery((prev) => ({ ...prev, roll: event.target.value }))}
                  placeholder="Roll Number"
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 transition focus:ring"
                />
                <input
                  required
                  value={resultQuery.registration}
                  onChange={(event) => setResultQuery((prev) => ({ ...prev, registration: event.target.value }))}
                  placeholder="Registration Number"
                  className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 transition focus:ring"
                />
                <button
                  type="submit"
                  className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-black"
                >
                  Search Result
                </button>
              </form>
              <datalist id="sessions">
                {SESSION_OPTIONS.map((session) => (
                  <option key={session} value={session} />
                ))}
              </datalist>
              {publicMessage && <p className="mt-4 text-sm font-medium text-rose-600">{publicMessage}</p>}
            </section>

            {searchedResult && (
              <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-xl font-semibold text-slate-900">Published Result</h3>
                    <p className="text-sm text-slate-600">
                      {searchedResult.student.name} | Roll: {searchedResult.student.roll} | Reg: {searchedResult.student.registration}
                    </p>
                  </div>
                  <button
                    onClick={() => downloadResultPdf(searchedResult)}
                    className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
                  >
                    Download Premium PDF
                  </button>
                </div>
                <div className="mt-5 overflow-x-auto">
                  <table className="min-w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-600">
                        <th className="py-2">Subject</th>
                        <th className="py-2">Marks</th>
                        <th className="py-2">Grade</th>
                        <th className="py-2">Grade Point</th>
                      </tr>
                    </thead>
                    <tbody>
                      {searchedResult.student.subjectResults.map((item) => (
                        <tr key={item.subject} className="border-b border-slate-100 transition hover:bg-slate-50">
                          <td className="py-2">{item.subject}</td>
                          <td className="py-2">{item.marks === null ? "N/A" : item.marks}</td>
                          <td className="py-2">{item.grade}</td>
                          <td className="py-2">{item.gradePoint.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-4 text-lg font-semibold text-slate-900">CGPA: {searchedResult.student.cgpa.toFixed(2)}</p>
              </section>
            )}
          </main>
        </>
      )}

      {activePanel === "login" && (
        <div className="grid min-h-screen place-items-center bg-slate-100 px-4 py-10">
          <form
            onSubmit={handleAdminLogin}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <h2 className="text-2xl font-semibold text-slate-900">Admin Login</h2>
            <p className="mt-1 text-sm text-slate-600">Enter authorized username and password.</p>
            <div className="mt-5 space-y-4">
              <input
                required
                value={loginForm.username}
                onChange={(event) => setLoginForm((prev) => ({ ...prev, username: event.target.value }))}
                placeholder="Username"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
              />
              <input
                required
                type="password"
                value={loginForm.password}
                onChange={(event) => setLoginForm((prev) => ({ ...prev, password: event.target.value }))}
                placeholder="Password"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
              />
            </div>
            {loginError && <p className="mt-3 text-sm text-rose-600">{loginError}</p>}
            <div className="mt-6 flex gap-3">
              <button type="submit" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-black">
                Login
              </button>
              <button
                type="button"
                className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                onClick={() => setActivePanel("public")}
              >
                Back
              </button>
            </div>
            <p className="mt-5 text-xs text-slate-500">Demo credential: admin / dept@123</p>
          </form>
        </div>
      )}

      {activePanel === "admin" && isLoggedIn && (
        <>
          {adminHeader}
          <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr] lg:px-8">
            <aside className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
              {[
                ["dashboard", "Dashboard"],
                ["studentEntry", "Student Data Entry"],
                ["savedStudents", "Saved Students"],
                ["marksEntry", "Marks Entry"],
                ["savedResults", "Saved Result Portal"]
              ].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setAdminTab(key as typeof adminTab)}
                  className={`mb-2 w-full rounded-md px-3 py-2 text-left text-sm font-medium transition ${
                    adminTab === key ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </aside>

            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              {adminTab === "dashboard" && (
                <div className="space-y-3">
                  <h3 className="text-2xl font-semibold text-slate-900">Admin Dashboard</h3>
                  <p className="text-sm text-slate-600">Manage student data, marks, and publish results to live portal.</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-md border border-slate-200 p-4">
                      <p className="text-xs uppercase tracking-wide text-slate-500">Students</p>
                      <p className="mt-1 text-2xl font-semibold">{students.length}</p>
                    </div>
                    <div className="rounded-md border border-slate-200 p-4">
                      <p className="text-xs uppercase tracking-wide text-slate-500">Saved Sheets</p>
                      <p className="mt-1 text-2xl font-semibold">{marksheets.length}</p>
                    </div>
                    <div className="rounded-md border border-slate-200 p-4">
                      <p className="text-xs uppercase tracking-wide text-slate-500">Published Cohorts</p>
                      <p className="mt-1 text-2xl font-semibold">{published.length}</p>
                    </div>
                  </div>
                </div>
              )}

              {adminTab === "studentEntry" && (
                <form onSubmit={handleStudentSave} className="space-y-4">
                  <h3 className="text-xl font-semibold text-slate-900">Student Data Entry</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <select
                      required
                      value={studentForm.course}
                      onChange={(event) =>
                        setStudentForm((prev) => ({ ...prev, course: event.target.value, year: "" }))
                      }
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Select Course</option>
                      {Object.keys(COURSE_DATA).map((course) => (
                        <option key={course} value={course}>
                          {course}
                        </option>
                      ))}
                    </select>
                    <input
                      list="sessions"
                      required
                      placeholder="Session"
                      value={studentForm.session}
                      onChange={(event) => setStudentForm((prev) => ({ ...prev, session: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    />
                    <select
                      required
                      value={studentForm.year}
                      onChange={(event) => setStudentForm((prev) => ({ ...prev, year: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Select Year</option>
                      {yearsForCourse.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={studentForm.name}
                      onChange={(event) => setStudentForm((prev) => ({ ...prev, name: event.target.value }))}
                      placeholder="Student Name"
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    />
                    <input
                      required
                      value={studentForm.fatherName}
                      onChange={(event) => setStudentForm((prev) => ({ ...prev, fatherName: event.target.value }))}
                      placeholder="Father Name"
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    />
                  </div>
                  {studentMessage && <p className="text-sm text-indigo-700">{studentMessage}</p>}
                  <div className="flex gap-3">
                    <button type="submit" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-black">
                      {editingStudentId ? "Update Student" : "Save Student"}
                    </button>
                    {editingStudentId && (
                      <button
                        type="button"
                        onClick={resetStudentForm}
                        className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel Edit
                      </button>
                    )}
                  </div>
                </form>
              )}

              {adminTab === "savedStudents" && (
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold text-slate-900">Saved Student Portal</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <select
                      value={studentFilters.course}
                      onChange={(event) => setStudentFilters((prev) => ({ ...prev, course: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Course</option>
                      {Object.keys(COURSE_DATA).map((course) => (
                        <option key={course} value={course}>
                          {course}
                        </option>
                      ))}
                    </select>
                    <input
                      list="sessions"
                      placeholder="Session"
                      value={studentFilters.session}
                      onChange={(event) => setStudentFilters((prev) => ({ ...prev, session: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    />
                    <select
                      value={studentFilters.year}
                      onChange={(event) => setStudentFilters((prev) => ({ ...prev, year: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Year</option>
                      {(studentFilters.course ? Object.keys(COURSE_DATA[studentFilters.course]) : []).map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => setStudentSearch(studentFilters)}
                      className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-black"
                    >
                      Search
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600">
                          <th className="py-2">Name</th>
                          <th className="py-2">Father Name</th>
                          <th className="py-2">Roll</th>
                          <th className="py-2">Registration</th>
                          <th className="py-2">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredStudents.map((student) => (
                          <tr key={student.id} className="border-b border-slate-100">
                            <td className="py-2">{student.name}</td>
                            <td className="py-2">{student.fatherName}</td>
                            <td className="py-2">{student.roll}</td>
                            <td className="py-2">{student.registration}</td>
                            <td className="py-2">
                              <div className="flex gap-2">
                                <button
                                  onClick={() => handleStudentEdit(student)}
                                  className="rounded-md border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                                >
                                  Edit
                                </button>
                                <button
                                  onClick={() => handleStudentDelete(student.id)}
                                  className="rounded-md border border-rose-300 px-2 py-1 text-xs text-rose-600 hover:bg-rose-50"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {adminTab === "marksEntry" && (
                <form onSubmit={handleSaveMarks} className="space-y-4">
                  <h3 className="text-xl font-semibold text-slate-900">Marks Entry</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <select
                      required
                      value={marksForm.course}
                      onChange={(event) =>
                        setMarksForm({ course: event.target.value, session: marksForm.session, year: "", subject: "" })
                      }
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Course Name</option>
                      {Object.keys(COURSE_DATA).map((course) => (
                        <option key={course} value={course}>
                          {course}
                        </option>
                      ))}
                    </select>
                    <input
                      list="sessions"
                      required
                      placeholder="Session"
                      value={marksForm.session}
                      onChange={(event) => setMarksForm((prev) => ({ ...prev, session: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    />
                    <select
                      required
                      value={marksForm.year}
                      onChange={(event) => setMarksForm((prev) => ({ ...prev, year: event.target.value, subject: "" }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Year</option>
                      {marksYears.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                    <select
                      required
                      value={marksForm.subject}
                      onChange={(event) => setMarksForm((prev) => ({ ...prev, subject: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Subject (Auto)</option>
                      {marksSubjects.map((subject) => (
                        <option key={subject} value={subject}>
                          {subject}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <table className="min-w-full text-left text-sm">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-3 py-2">Student</th>
                          <th className="px-3 py-2">Roll</th>
                          <th className="px-3 py-2">Registration</th>
                          <th className="px-3 py-2">Marks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cohortStudents.map((student) => (
                          <tr key={student.id} className="border-t border-slate-200">
                            <td className="px-3 py-2">{student.name}</td>
                            <td className="px-3 py-2">{student.roll}</td>
                            <td className="px-3 py-2">{student.registration}</td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={markInputs[student.id] ?? ""}
                                onChange={(event) =>
                                  setMarkInputs((prev) => ({ ...prev, [student.id]: event.target.value }))
                                }
                                className="w-24 rounded-md border border-slate-300 px-2 py-1"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {marksMessage && <p className="text-sm text-indigo-700">{marksMessage}</p>}
                  <button type="submit" className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-black">
                    {editingSheetId ? "Update Marks" : "Save Marks"}
                  </button>
                </form>
              )}

              {adminTab === "savedResults" && (
                <div className="space-y-4">
                  <h3 className="text-xl font-semibold text-slate-900">Saved Result Portal</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <select
                      value={marksSearch.course}
                      onChange={(event) => setMarksSearch((prev) => ({ ...prev, course: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Course</option>
                      {Object.keys(COURSE_DATA).map((course) => (
                        <option key={course} value={course}>
                          {course}
                        </option>
                      ))}
                    </select>
                    <input
                      list="sessions"
                      placeholder="Session"
                      value={marksSearch.session}
                      onChange={(event) => setMarksSearch((prev) => ({ ...prev, session: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    />
                    <select
                      value={marksSearch.year}
                      onChange={(event) => setMarksSearch((prev) => ({ ...prev, year: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    >
                      <option value="">Year</option>
                      {(marksSearch.course ? Object.keys(COURSE_DATA[marksSearch.course]) : []).map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder="Subject (optional)"
                      value={marksSearch.subject}
                      onChange={(event) => setMarksSearch((prev) => ({ ...prev, subject: event.target.value }))}
                      className="rounded-md border border-slate-300 px-3 py-2 text-sm outline-none ring-indigo-200 focus:ring"
                    />
                    <div className="rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-500">Results: {filteredSheets.length}</div>
                  </div>

                  <div className="space-y-4">
                    {filteredSheets.map((sheet) => (
                      <div key={sheet.id} className="rounded-lg border border-slate-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <p className="text-sm font-semibold text-slate-900">
                            {sheet.course} | {sheet.session} | {sheet.year} | {sheet.subject}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              onClick={() => handleSheetEdit(sheet)}
                              className="rounded-md border border-slate-300 px-3 py-1 text-xs hover:bg-slate-50"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleSheetDelete(sheet.id)}
                              className="rounded-md border border-rose-300 px-3 py-1 text-xs text-rose-600 hover:bg-rose-50"
                            >
                              Delete
                            </button>
                            <button
                              onClick={() => publishCohortResults(sheet.course, sheet.session, sheet.year)}
                              className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-500"
                            >
                              Publish Result Online
                            </button>
                          </div>
                        </div>
                        <div className="mt-3 overflow-x-auto">
                          <table className="min-w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="py-1">Student</th>
                                <th className="py-1">Roll</th>
                                <th className="py-1">Marks</th>
                              </tr>
                            </thead>
                            <tbody>
                              {sheet.entries.map((entry) => {
                                const student = students.find((item) => item.id === entry.studentId);
                                return (
                                  <tr key={entry.studentId} className="border-b border-slate-100">
                                    <td className="py-1">{student?.name ?? "Unknown"}</td>
                                    <td className="py-1">{student?.roll ?? "-"}</td>
                                    <td className="py-1">{entry.marks}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
