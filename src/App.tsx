import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query } from 'firebase/firestore';
import { auth, db, googleProvider, testConnection } from './firebase';
import {
  AppDataState,
  AuditLog,
  isSuperAdminEmail,
  CashAccount,
  CashMutation,
  ChartOfAccount,
  Expense,
  Income,
  InstitutionSettings,
  Invoice,
  InvoicePayment,
  InvoiceSettings,
  JournalEntry,
  NavPage,
  RoleAssignment,
  Staff,
  StaffSalary,
  Student,
  StudentPayment,
  Teacher,
  TeacherHonor,
  UserProfile,
} from './types';
import { DEFAULT_INVOICE_SETTINGS, DEFAULT_SETTINGS } from './data/defaults';
import {
  Actor,
  checkUserRoleAssignment,
  ensureUserProfileDoc,
  initializeMasterData,
} from './services/financeService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoadingOverlay, ToastContainer, ToastMessage } from './components/UiPrimitives';
import { LoginScreen, UnauthorizedScreen } from './components/LoginScreen';
import { AppShell } from './components/AppShell';
import { ReceiptData, ReceiptModal } from './components/ReceiptModal';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { IncomesPage } from './pages/IncomesPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { PayrollPage } from './pages/PayrollPage';
import { CashBankPage } from './pages/CashBankPage';
import { AccountingPage } from './pages/AccountingPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { GasExportPage } from './pages/GasExportPage';
import { InvoicesPage } from './pages/InvoicesPage';

const EMPTY_DATA: AppDataState = {
  settings: DEFAULT_SETTINGS,
  invoiceSettings: DEFAULT_INVOICE_SETTINGS,
  users: [],
  roleAssignments: [],
  students: [],
  teachers: [],
  staff: [],
  cashAccounts: [],
  coa: [],
  incomes: [],
  expenses: [],
  studentPayments: [],
  invoices: [],
  invoicePayments: [],
  teacherHonors: [],
  staffSalaries: [],
  cashMutations: [],
  journals: [],
  auditLogs: [],
};

function AppContent() {
  const [authChecking, setAuthChecking] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [data, setData] = useState<AppDataState>(EMPTY_DATA);
  const [dataReady, setDataReady] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    testConnection();
  }, []);

  // Auth & RBAC resolution
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setUnauthorizedEmail(null);
      setUserProfile(null);
      setDataReady(false);

      if (!user) {
        setAuthChecking(false);
        return;
      }

      const email = (user.email || '').toLowerCase();
      try {
        let assignedRole: UserProfile['role'] | null = null;
        let displayName = user.displayName || email;

        if (isSuperAdminEmail(email) && user.emailVerified) {
          assignedRole = 'admin';
        } else if (user.emailVerified) {
          const assignment = await checkUserRoleAssignment(email);
          if (assignment && assignment.active) {
            assignedRole = assignment.role;
            displayName = assignment.displayName || displayName;
          }
        }

        if (!assignedRole) {
          setUnauthorizedEmail(user.email || 'Akun Google');
          setAuthChecking(false);
          return;
        }

        const profile: UserProfile = {
          uid: user.uid,
          email: user.email || email,
          displayName,
          role: assignedRole,
          active: true,
        };
        await ensureUserProfileDoc(profile);
        setUserProfile(profile);
      } catch (err) {
        console.error('Auth resolution failed:', err);
        setAuthError('Gagal memverifikasi hak akses akun. Silakan coba masuk kembali.');
      } finally {
        setAuthChecking(false);
      }
    });
    return unsub;
  }, []);

  // Live Firestore subscriptions scoped to authenticated & authorized user
  useEffect(() => {
    if (!userProfile || !firebaseUser) return;
    const unsubs: (() => void)[] = [];
    const safeErr = (label: string) => (err: Error) => {
      console.warn(`Firestore listener (${label}):`, err.message);
    };

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'institution'),
        (snap) => {
          if (snap.exists()) {
            setData((prev) => ({
              ...prev,
              settings: { ...DEFAULT_SETTINGS, ...(snap.data() as InstitutionSettings) },
            }));
          }
          setDataReady(true);
        },
        safeErr('settings')
      )
    );

    const bindCol = <T,>(colName: string, key: keyof AppDataState, maxDocs = 500) => {
      unsubs.push(
        onSnapshot(
          query(collection(db, colName), limit(maxDocs)),
          (snap) => {
            const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as T[];
            setData((prev) => ({ ...prev, [key]: list }));
          },
          safeErr(colName)
        )
      );
    };

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'invoice'),
        (snap) => {
          if (snap.exists()) {
            setData((prev) => ({
              ...prev,
              invoiceSettings: { ...DEFAULT_INVOICE_SETTINGS, ...(snap.data() as InvoiceSettings) },
            }));
          }
        },
        safeErr('invoiceSettings')
      )
    );

    bindCol<Student>('students', 'students', 500);
    bindCol<Teacher>('teachers', 'teachers', 200);
    bindCol<Staff>('staff', 'staff', 200);
    bindCol<CashAccount>('cashAccounts', 'cashAccounts', 100);
    bindCol<ChartOfAccount>('coa', 'coa', 200);
    bindCol<Income>('incomes', 'incomes', 500);
    bindCol<Expense>('expenses', 'expenses', 500);
    bindCol<StudentPayment>('studentPayments', 'studentPayments', 500);
    bindCol<Invoice>('invoices', 'invoices', 500);
    bindCol<InvoicePayment>('invoicePayments', 'invoicePayments', 500);
    bindCol<TeacherHonor>('teacherHonors', 'teacherHonors', 300);
    bindCol<StaffSalary>('staffSalaries', 'staffSalaries', 300);
    bindCol<CashMutation>('cashMutations', 'cashMutations', 500);
    bindCol<JournalEntry>('journals', 'journals', 500);

    if (userProfile.role === 'admin') {
      bindCol<UserProfile>('users', 'users', 100);
      bindCol<RoleAssignment>('roleAssignments', 'roleAssignments', 100);
    }
    if (userProfile.role === 'admin' || userProfile.role === 'pimpinan') {
      bindCol<AuditLog>('auditLogs', 'auditLogs', 250);
    }

    const readyTimer = setTimeout(() => setDataReady(true), 1200);

    return () => {
      clearTimeout(readyTimer);
      unsubs.forEach((fn) => fn());
    };
  }, [userProfile, firebaseUser]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error(err);
      setAuthError('Login dibatalkan atau pop-up diblokir oleh browser. Izinkan pop-up dan coba lagi.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setUserProfile(null);
    setData(EMPTY_DATA);
    setActivePage('dashboard');
  };

  const actor: Actor | null = useMemo(() => {
    if (!userProfile) return null;
    return {
      uid: userProfile.uid,
      email: userProfile.email,
      displayName: userProfile.displayName,
      role: userProfile.role,
    };
  }, [userProfile]);

  const handleInitMaster = async () => {
    if (!actor) return;
    setInitializing(true);
    try {
      await initializeMasterData(actor);
      notify('success', 'Data master awal (Pengaturan, COA standar, Akun Kas & Bank) berhasil dibuat.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menginisialisasi data master.');
    } finally {
      setInitializing(false);
    }
  };

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F6F9]">
        <LoadingOverlay label="Memverifikasi sesi pengguna..." />
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <>
        <LoginScreen onSignIn={handleSignIn} signingIn={signingIn} errorMessage={authError} />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
      </>
    );
  }

  if (unauthorizedEmail || !userProfile || !actor) {
    return <UnauthorizedScreen email={unauthorizedEmail || firebaseUser.email || ''} onLogout={handleLogout} />;
  }

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={setActivePage}
        userProfile={userProfile}
        settings={data.settings}
        onLogout={handleLogout}
      >
        {!dataReady ? (
          <LoadingOverlay label="Memuat data keuangan dari server..." />
        ) : (
          <>
            {activePage === 'dashboard' && (
              <DashboardPage
                data={data}
                userProfile={userProfile}
                onNavigate={setActivePage}
                onInitMaster={handleInitMaster}
                initializing={initializing}
              />
            )}
            {activePage === 'students' && (
              <StudentsPage students={data.students} userProfile={userProfile} actor={actor} notify={notify} />
            )}
            {activePage === 'payments' && (
              <PaymentsPage data={data} userProfile={userProfile} actor={actor} notify={notify} onPrintReceipt={setReceipt} />
            )}
            {activePage.startsWith('invoices_') && (
              <InvoicesPage
                mode={activePage}
                data={data}
                userProfile={userProfile}
                actor={actor}
                notify={notify}
                onNavigate={setActivePage}
              />
            )}
            {activePage === 'incomes' && (
              <IncomesPage data={data} userProfile={userProfile} actor={actor} notify={notify} onPrintReceipt={setReceipt} />
            )}
            {activePage === 'expenses' && (
              <ExpensesPage data={data} userProfile={userProfile} actor={actor} notify={notify} onPrintReceipt={setReceipt} />
            )}
            {activePage === 'payroll' && (
              <PayrollPage data={data} userProfile={userProfile} actor={actor} notify={notify} />
            )}
            {activePage === 'cash' && (
              <CashBankPage data={data} userProfile={userProfile} actor={actor} notify={notify} />
            )}
            {activePage === 'accounting' && (
              <AccountingPage data={data} userProfile={userProfile} actor={actor} notify={notify} />
            )}
            {activePage === 'reports' && <ReportsPage data={data} notify={notify} />}
            {activePage === 'settings' && (
              <SettingsPage
                data={data}
                userProfile={userProfile}
                actor={actor}
                notify={notify}
                onInitMaster={handleInitMaster}
                initializing={initializing}
              />
            )}
            {activePage === 'gas' && <GasExportPage notify={notify} />}
          </>
        )}
      </AppShell>

      <ReceiptModal receipt={receipt} settings={data.settings} onClose={() => setReceipt(null)} />
      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))} />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
