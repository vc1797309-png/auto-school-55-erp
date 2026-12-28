import { type FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Route, Switch, useLocation, Router as WouterRouter, Link } from 'wouter';
import { QRCodeSVG } from 'qrcode.react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CalendarDays,
  CarFront, Check, CheckCircle2, ChevronDown, CircleHelp, ClipboardCheck,
  Clock3, CreditCard, Download, Fuel, Gauge, GraduationCap, LayoutDashboard,
  LogOut, Menu, Printer, QrCode, Search, ShieldCheck, SlidersHorizontal,
  Sparkles, UserRound, Users, WalletCards, X,
} from 'lucide-react';
import {
  getGetAutoSchool55ConfigQueryKey, getGetAutoSchool55DashboardQueryKey,
  getGetAutoSchool55DrivingRecordQueryKey, getGetAutoSchool55PayrollQueryKey,
  getGetAutoSchool55SessionQueryKey, getGetAutoSchool55StudentDashboardQueryKey,
  getGetAutoSchool55StudentQrQueryKey, getGetAutoSchool55StudentSessionQueryKey,
  getListAutoSchool55CadetsQueryKey, getListAutoSchool55DrivingSlotsQueryKey,
  getListAutoSchool55ExamReadinessQueryKey, getListAutoSchool55FuelLogsQueryKey,
  getListAutoSchool55InstructorsQueryKey, getListAutoSchool55InstallmentsQueryKey,
  useBookAutoSchool55DrivingSlot, useBookAutoSchool55StudentDrivingSlot,
  useCancelAutoSchool55StudentDrivingSlot,
  useCompleteAutoSchool55DrivingLesson, useCreateAutoSchool55Cadet,
  useCreateAutoSchool55DrivingSlot, useCreateAutoSchool55FuelLog,
  useCreateAutoSchool55Instructor, useCreateAutoSchool55Installment,
  useDecideAutoSchool55Installment, useGetAutoSchool55Config,
  useGetAutoSchool55Dashboard, useGetAutoSchool55DrivingRecord,
  useGetAutoSchool55Payroll, useGetAutoSchool55Session,
  useGetAutoSchool55StudentDashboard, useGetAutoSchool55StudentQr,
  useGetAutoSchool55StudentSession, useListAutoSchool55Cadets,
  useListAutoSchool55DrivingSlots, useListAutoSchool55ExamReadiness,
  useListAutoSchool55FuelLogs, useListAutoSchool55Instructors,
  useListAutoSchool55Installments, useLoginAutoSchool55CadetTelegram,
  useLoginAutoSchool55Staff, useLogoutAutoSchool55Staff,
  useReportAutoSchool55StudentPayment,
  useUpdateAutoSchool55Cadet,
} from '@workspace/api-client-react';
import type {
  AutoSchool55Cadet, AutoSchool55DrivingSlot, AutoSchool55ExamReadiness,
  AutoSchool55FuelLog, AutoSchool55Installment, AutoSchool55Instructor,
  AutoSchool55PayrollRow, AutoSchool55StudentDashboard,
} from '@workspace/api-client-react';

type Role = 'cadet' | 'instructor' | 'methodist' | 'director';
type Mode = 'demo' | 'database';
const ROLE_INFO: Record<Role, { label: string; path: string; icon: typeof UserRound; greeting: string }> = {
  cadet: { label: 'Курсант', path: '/', icon: UserRound, greeting: 'Моё обучение' },
  instructor: { label: 'Инструктор', path: '/instructor', icon: CarFront, greeting: 'Рабочий день' },
  methodist: { label: 'Методист', path: '/methodist', icon: ClipboardCheck, greeting: 'Учебный отдел' },
  director: { label: 'Директор', path: '/director', icon: LayoutDashboard, greeting: 'Обзор школы' },
};

const freshDate = (offset = 0, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const nextSlotDate = (offset = 0, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(hour, 0, 0, 0);
  if (d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d.toISOString();
};
function loadDemo<T>(key: string, fallback: T): T {
  try { const stored = localStorage.getItem(key); return stored ? JSON.parse(stored) as T : fallback; } catch { return fallback; }
}

const demoInstructors: AutoSchool55Instructor[] = [
  { id: 'i-01', fullName: 'Алексей Воронцов', carModel: 'Lada Vesta', carPlate: 'А 417 КМ 55', transmission: 'MT', ratePerAcademicHour: 720, fuelNormLPer100Km: 8.4, isActive: true },
  { id: 'i-02', fullName: 'Марина Лебедева', carModel: 'Kia Rio', carPlate: 'В 238 РТ 55', transmission: 'AT', ratePerAcademicHour: 760, fuelNormLPer100Km: 7.8, isActive: true },
  { id: 'i-03', fullName: 'Дмитрий Савельев', carModel: 'Lada Granta', carPlate: 'С 693 ЕН 55', transmission: 'MT', ratePerAcademicHour: 690, fuelNormLPer100Km: 8.1, isActive: true },
];
const demoCadets: AutoSchool55Cadet[] = [
  { id: 'c-01', contractNumber: 'АШ-2418', fullName: 'Анастасия Морозова', phone: '+7 900 000-18-24', branchName: 'Центральный', groupNumber: 'ОМ-24/18', instructorId: 'i-01', transmission: 'MT', totalHoursRequired: 56, hoursCompleted: 38, medCertExpiresOn: '2027-09-18', internalTheoryPassed: true, totalContractPrice: 48500, paidAmount: 32000, isBlockedByDebt: false, medCertValid: true, examSubmittedAt: null, nextPaymentDue: '2027-05-28', createdAt: '2026-01-15T09:00:00Z' },
  { id: 'c-02', contractNumber: 'АШ-2391', fullName: 'Илья Кузнецов', phone: '+7 900 000-21-76', branchName: 'Левобережный', groupNumber: 'ОМ-24/16', instructorId: 'i-02', transmission: 'AT', totalHoursRequired: 54, hoursCompleted: 44, medCertExpiresOn: '2027-08-02', internalTheoryPassed: true, totalContractPrice: 51200, paidAmount: 51200, isBlockedByDebt: false, medCertValid: true, examSubmittedAt: null, nextPaymentDue: null, createdAt: '2026-01-08T09:00:00Z' },
  { id: 'c-03', contractNumber: 'АШ-2450', fullName: 'Полина Фёдорова', phone: '+7 900 000-33-40', branchName: 'Центральный', groupNumber: 'ОМ-24/20', instructorId: 'i-03', transmission: 'MT', totalHoursRequired: 56, hoursCompleted: 22, medCertExpiresOn: '2027-06-11', internalTheoryPassed: false, totalContractPrice: 46800, paidAmount: 18400, isBlockedByDebt: true, medCertValid: true, examSubmittedAt: null, nextPaymentDue: '2027-05-21', createdAt: '2026-02-02T09:00:00Z' },
  { id: 'c-04', contractNumber: 'АШ-2362', fullName: 'Кирилл Данилов', phone: '+7 900 000-42-06', branchName: 'Северный', groupNumber: 'ОМ-24/15', instructorId: 'i-01', transmission: 'MT', totalHoursRequired: 56, hoursCompleted: 56, medCertExpiresOn: '2027-12-01', internalTheoryPassed: true, totalContractPrice: 49900, paidAmount: 49900, isBlockedByDebt: false, medCertValid: true, examSubmittedAt: null, nextPaymentDue: null, createdAt: '2025-12-11T09:00:00Z' },
  { id: 'c-05', contractNumber: 'АШ-2471', fullName: 'Елизавета Никитина', phone: '+7 900 000-55-28', branchName: 'Левобережный', groupNumber: 'ОМ-24/21', instructorId: 'i-02', transmission: 'AT', totalHoursRequired: 54, hoursCompleted: 31, medCertExpiresOn: '2027-10-22', internalTheoryPassed: true, totalContractPrice: 48500, paidAmount: 39800, isBlockedByDebt: false, medCertValid: true, examSubmittedAt: null, nextPaymentDue: '2027-06-03', createdAt: '2026-02-22T09:00:00Z' },
];
const demoSlots: AutoSchool55DrivingSlot[] = [
  { id: 's-01', instructorId: 'i-01', cadetId: 'c-01', slotStart: nextSlotDate(0, 9), academicHours: 2, meetingPoint: 'Автодром на Волгоградской', lessonTopic: 'Маневрирование на площадке', status: 'booked', completedAt: null, cadetName: 'Анастасия Морозова', instructorName: 'Алексей Воронцов', carModel: 'Lada Vesta', carPlate: 'А 417 КМ 55' },
  { id: 's-02', instructorId: 'i-01', cadetId: 'c-04', slotStart: nextSlotDate(0, 11), academicHours: 2, meetingPoint: 'Автодром на Волгоградской', lessonTopic: 'Парковка задним ходом', status: 'booked', completedAt: null, cadetName: 'Кирилл Данилов', instructorName: 'Алексей Воронцов', carModel: 'Lada Vesta', carPlate: 'А 417 КМ 55' },
  { id: 's-03', instructorId: 'i-02', cadetId: null, slotStart: nextSlotDate(0, 13), academicHours: 2, meetingPoint: 'КДЦ Маяковский', lessonTopic: 'Городской маршрут', status: 'available', completedAt: null, cadetName: null, instructorName: 'Марина Лебедева', carModel: 'Kia Rio', carPlate: 'В 238 РТ 55' },
  { id: 's-04', instructorId: 'i-02', cadetId: null, slotStart: nextSlotDate(1, 10), academicHours: 2, meetingPoint: 'КДЦ Маяковский', lessonTopic: 'Начало движения и остановка', status: 'available', completedAt: null, cadetName: null, instructorName: 'Марина Лебедева', carModel: 'Kia Rio', carPlate: 'В 238 РТ 55' },
  { id: 's-05', instructorId: 'i-03', cadetId: null, slotStart: nextSlotDate(2, 15), academicHours: 2, meetingPoint: 'Автодром на Волгоградской', lessonTopic: 'Перестроения в потоке', status: 'available', completedAt: null, cadetName: null, instructorName: 'Дмитрий Савельев', carModel: 'Lada Granta', carPlate: 'С 693 ЕН 55' },
  { id: 's-06', instructorId: 'i-01', cadetId: 'c-01', slotStart: nextSlotDate(2, 9), academicHours: 2, meetingPoint: 'КДЦ Маяковский', lessonTopic: 'Городской маршрут', status: 'booked', completedAt: null, cadetName: 'Анастасия Морозова', instructorName: 'Алексей Воронцов', carModel: 'Lada Vesta', carPlate: 'А 417 КМ 55' },
];
const demoInstallments: AutoSchool55Installment[] = [
  { id: 'p-01', cadetId: 'c-01', cadetName: 'Анастасия Морозова', amountRub: 12000, dueDate: '2027-05-28', paidAt: null, purpose: 'Оплата обучения · этап 3', status: 'pending', createdAt: freshDate(-2) },
  { id: 'p-02', cadetId: 'c-03', cadetName: 'Полина Фёдорова', amountRub: 9800, dueDate: '2026-05-21', paidAt: null, purpose: 'Оплата обучения · этап 2', status: 'overdue', createdAt: freshDate(-6) },
  { id: 'p-03', cadetId: 'c-05', cadetName: 'Елизавета Никитина', amountRub: 8700, dueDate: '2027-06-03', paidAt: null, purpose: 'Оплата обучения · этап 3', status: 'pending', createdAt: freshDate(-1) },
];
const demoFuelLogs: AutoSchool55FuelLog[] = [
  { id: 'f-01', instructorId: 'i-01', shiftDate: new Date().toISOString().slice(0, 10), odometerStart: 42318, odometerEnd: 42401, fuelLiters: 7.4, distanceKm: 83, expectedFuelLiters: 6.97, varianceLiters: .43, createdAt: freshDate() },
  { id: 'f-02', instructorId: 'i-02', shiftDate: new Date().toISOString().slice(0, 10), odometerStart: 28104, odometerEnd: 28188, fuelLiters: 6.8, distanceKm: 84, expectedFuelLiters: 6.55, varianceLiters: .25, createdAt: freshDate() },
];
const demoPayroll: AutoSchool55PayrollRow[] = [
  { instructorId: 'i-01', instructorName: 'Алексей Воронцов', completedLessons: 47, academicHours: 94, ratePerAcademicHour: 720, amountRub: 67680 },
  { instructorId: 'i-02', instructorName: 'Марина Лебедева', completedLessons: 42, academicHours: 84, ratePerAcademicHour: 760, amountRub: 63840 },
  { instructorId: 'i-03', instructorName: 'Дмитрий Савельев', completedLessons: 39, academicHours: 78, ratePerAcademicHour: 690, amountRub: 53820 },
];

const money = (n = 0) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(n) + ' ₽';
const dateLabel = (iso: string) => new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(iso));
const timeLabel = (iso: string) => new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const invalidateAll = (qc: ReturnType<typeof useQueryClient>) => {
  void qc.invalidateQueries({ queryKey: getGetAutoSchool55DashboardQueryKey() });
  void qc.invalidateQueries({ queryKey: getListAutoSchool55CadetsQueryKey() });
  void qc.invalidateQueries({ queryKey: getListAutoSchool55InstructorsQueryKey() });
  void qc.invalidateQueries({ queryKey: getListAutoSchool55DrivingSlotsQueryKey() });
  void qc.invalidateQueries({ queryKey: getListAutoSchool55InstallmentsQueryKey() });
  void qc.invalidateQueries({ queryKey: getListAutoSchool55ExamReadinessQueryKey() });
  void qc.invalidateQueries({ queryKey: getListAutoSchool55FuelLogsQueryKey() });
};

function AppFrame() {
  const [path, setPath] = useLocation();
  const qc = useQueryClient();
  const [role, setRole] = useState<Role>(() => (localStorage.getItem('as55-role') as Role) || 'cadet');
  const [mode, setMode] = useState<Mode>(() => localStorage.getItem('as55-mode') === 'database' ? 'database' : 'demo');
  const [mobileNav, setMobileNav] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState<'login' | 'createCadet' | 'installment' | 'fuel' | 'lesson' | null>(null);
  const [selectedRecord, setSelectedRecord] = useState<string>('');
  const [demoCadetRows, setDemoCadetRows] = useState(() =>
    loadDemo<AutoSchool55Cadet[]>('as55-demo-cadets', demoCadets).map(cadet => ({
      ...cadet,
      transmission: cadet.transmission ?? demoCadets.find(seed => seed.id === cadet.id)?.transmission ?? 'MT',
      totalHoursRequired: (cadet.transmission ?? demoCadets.find(seed => seed.id === cadet.id)?.transmission) === 'AT'
        ? 54
        : cadet.totalHoursRequired,
      medCertExpiresOn: cadet.medCertExpiresOn && cadet.medCertExpiresOn < new Date().toISOString().slice(0, 10)
        ? demoCadets.find(seed => seed.id === cadet.id)?.medCertExpiresOn ?? cadet.medCertExpiresOn
        : cadet.medCertExpiresOn,
      medCertValid: Boolean(
        cadet.medCertExpiresOn &&
        (cadet.medCertExpiresOn >= new Date().toISOString().slice(0, 10) ||
          (demoCadets.find(seed => seed.id === cadet.id)?.medCertExpiresOn ?? '') >= new Date().toISOString().slice(0, 10)),
      ),
    })),
  );
  const [demoInstructorRows, setDemoInstructorRows] = useState(() => loadDemo('as55-demo-instructors', demoInstructors));
  const [demoSlotRows, setDemoSlotRows] = useState(() => {
    const saved = loadDemo<AutoSchool55DrivingSlot[]>('as55-demo-slots', demoSlots);
    const refreshed = saved.map(slot => {
      const seed = demoSlots.find(item => item.id === slot.id);
      return {
        ...slot,
        slotStart: seed?.slotStart ?? slot.slotStart,
        meetingPoint: seed?.meetingPoint ?? slot.meetingPoint,
      };
    });
    return [...refreshed, ...demoSlots.filter(seed => !saved.some(slot => slot.id === seed.id))];
  });
  const [demoPayments, setDemoPayments] = useState(() =>
    loadDemo<AutoSchool55Installment[]>('as55-demo-installments', demoInstallments).map(payment => {
      const seed = demoInstallments.find(item => item.id === payment.id);
      const dueDate = seed?.dueDate ?? payment.dueDate;
      return {
        ...payment,
        dueDate,
        status: payment.status === 'pending' && dueDate < new Date().toISOString().slice(0, 10)
          ? 'overdue'
          : payment.status,
      };
    }),
  );
  const [demoFuelRows, setDemoFuelRows] = useState(() => loadDemo('as55-demo-fuel', demoFuelLogs));
  const [selectedLesson, setSelectedLesson] = useState<AutoSchool55DrivingSlot | null>(null);
  const [confirmationCode, setConfirmationCode] = useState('');
  const [scanOpen, setScanOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const [createInstructorOpen, setCreateInstructorOpen] = useState(false);
  const [createSlotOpen, setCreateSlotOpen] = useState(false);
  const [printRosterOpen, setPrintRosterOpen] = useState(false);
  useEffect(() => { localStorage.setItem('as55-demo-cadets', JSON.stringify(demoCadetRows)); }, [demoCadetRows]);
  useEffect(() => { localStorage.setItem('as55-demo-instructors', JSON.stringify(demoInstructorRows)); }, [demoInstructorRows]);
  useEffect(() => { localStorage.setItem('as55-demo-slots', JSON.stringify(demoSlotRows)); }, [demoSlotRows]);
  useEffect(() => {
    setDemoSlotRows(rows => rows.map(slot => {
      const seed = demoSlots.find(item => item.id === slot.id);
      return {
        ...slot,
        slotStart: seed?.slotStart ?? slot.slotStart,
        meetingPoint: seed?.meetingPoint ?? slot.meetingPoint,
      };
    }));
  }, []);
  useEffect(() => { localStorage.setItem('as55-demo-installments', JSON.stringify(demoPayments)); }, [demoPayments]);
  useEffect(() => { localStorage.setItem('as55-demo-fuel', JSON.stringify(demoFuelRows)); }, [demoFuelRows]);
  useEffect(() => {
    const currentRole = (Object.keys(ROLE_INFO) as Role[]).find(key => ROLE_INFO[key].path === path);
    if (currentRole && currentRole !== role) {
      setRole(currentRole);
      localStorage.setItem('as55-role', currentRole);
      setMobileNav(false);
    }
  }, [path, role]);

  const dayFrom = new Date(); dayFrom.setHours(0, 0, 0, 0);
  const dayTo = new Date(dayFrom); dayTo.setDate(dayTo.getDate() + 7);
  const slotParams = useMemo(() => ({ from: dayFrom.toISOString(), to: dayTo.toISOString() }), []);
  const monthParams = useMemo(() => ({ month: new Date().toISOString().slice(0, 7) }), []);

  const configQ = useGetAutoSchool55Config();
  const staffSessionQ = useGetAutoSchool55Session();
  const staffQueryEnabled = mode === 'database' && Boolean(staffSessionQ.data?.authenticated);
  const studentSessionQ = useGetAutoSchool55StudentSession();
  const dashboardQ = useGetAutoSchool55Dashboard({ query: { enabled: staffQueryEnabled } });
  const cadetsQ = useListAutoSchool55Cadets(undefined, { query: { enabled: staffQueryEnabled, queryKey: getListAutoSchool55CadetsQueryKey() } });
  const instructorsQ = useListAutoSchool55Instructors({ query: { enabled: staffQueryEnabled } });
  const slotsQ = useListAutoSchool55DrivingSlots(slotParams, { query: { enabled: staffQueryEnabled, queryKey: getListAutoSchool55DrivingSlotsQueryKey(slotParams) } });
  const readinessQ = useListAutoSchool55ExamReadiness({ query: { enabled: staffQueryEnabled } });
  const installmentsQ = useListAutoSchool55Installments({ query: { enabled: staffQueryEnabled } });
  const fuelQ = useListAutoSchool55FuelLogs({ query: { enabled: staffQueryEnabled } });
  const payrollQ = useGetAutoSchool55Payroll(monthParams, { query: { enabled: staffQueryEnabled, queryKey: getGetAutoSchool55PayrollQueryKey(monthParams) } });
  const studentDashboardQ = useGetAutoSchool55StudentDashboard({ query: { enabled: !!studentSessionQ.data?.authenticated, queryKey: getGetAutoSchool55StudentDashboardQueryKey() } });
  const studentQrQ = useGetAutoSchool55StudentQr({ query: { enabled: !!studentSessionQ.data?.authenticated, queryKey: getGetAutoSchool55StudentQrQueryKey() } });
  const loginStaff = useLoginAutoSchool55Staff();
  const logoutStaff = useLogoutAutoSchool55Staff();
  const loginCadet = useLoginAutoSchool55CadetTelegram();
  const createCadet = useCreateAutoSchool55Cadet();
  const updateCadet = useUpdateAutoSchool55Cadet();
  const createInstructor = useCreateAutoSchool55Instructor();
  const createSlot = useCreateAutoSchool55DrivingSlot();
  const bookSlot = useBookAutoSchool55DrivingSlot();
  const completeLesson = useCompleteAutoSchool55DrivingLesson();
  const createInstallment = useCreateAutoSchool55Installment();
  const decideInstallment = useDecideAutoSchool55Installment();
  const reportStudentPayment = useReportAutoSchool55StudentPayment();
  const createFuel = useCreateAutoSchool55FuelLog();
  const bookStudentSlot = useBookAutoSchool55StudentDrivingSlot();
  const cancelStudentSlot = useCancelAutoSchool55StudentDrivingSlot();
  const recordQ = useGetAutoSchool55DrivingRecord(selectedRecord, { query: { enabled: staffQueryEnabled && !!selectedRecord, queryKey: getGetAutoSchool55DrivingRecordQueryKey(selectedRecord) } });

  const cadets = mode === 'demo' ? demoCadetRows : (cadetsQ.data ?? []);
  const instructors = mode === 'demo' ? demoInstructorRows : (instructorsQ.data ?? []);
  const slots = mode === 'demo' ? demoSlotRows : (slotsQ.data ?? []);
  const readiness = mode === 'demo'
    ? demoCadetRows.map((cadet): AutoSchool55ExamReadiness => {
        const hoursReady = cadet.hoursCompleted >= cadet.totalHoursRequired;
        const medicalReady = Boolean(cadet.medCertExpiresOn && cadet.medCertExpiresOn >= new Date().toISOString().slice(0, 10));
        const theoryReady = Boolean(cadet.internalTheoryPassed);
        const paymentReady = cadet.paidAmount >= cadet.totalContractPrice;
        return {
          cadetId: cadet.id,
          contractNumber: cadet.contractNumber,
          fullName: cadet.fullName,
          branchName: cadet.branchName,
          groupNumber: cadet.groupNumber,
          hoursCompleted: cadet.hoursCompleted,
          hoursRequired: cadet.totalHoursRequired,
          hoursReady,
          medCertExpiresOn: cadet.medCertExpiresOn ?? null,
          examSubmittedAt: cadet.examSubmittedAt ?? null,
          medicalReady,
          internalTheoryPassed: theoryReady,
          theoryReady,
          totalContractPrice: cadet.totalContractPrice,
          paidAmount: cadet.paidAmount,
          paymentReady,
          eligible: hoursReady && medicalReady && theoryReady && paymentReady,
        };
      })
    : (readinessQ.data ?? []);
  const installments = mode === 'demo' ? demoPayments : (installmentsQ.data ?? []);
  const fuelLogs = mode === 'demo' ? demoFuelRows : (fuelQ.data ?? []);
  const payroll = mode === 'demo' ? demoPayroll : (payrollQ.data ?? []);
  const studentDash = mode === 'demo' ? null : studentDashboardQ.data;
  const cadetForRole = cadets[0];
  const dashboard = mode === 'demo'
    ? { cadetsCount: cadets.length, activeLessonsToday: slots.filter(s => s.status === 'booked').length, overdueDebtRub: installments.filter(p => p.status === 'overdue').reduce((sum, payment) => sum + payment.amountRub, 0), collectedMonthRub: 1846200, examReadyCount: readiness.filter(r => r.eligible).length, upcomingLessons: slots }
    : dashboardQ.data;
  const staffAuthenticated = !!staffSessionQ.data?.authenticated;
  const sourcePending = mode === 'database' && (dashboardQ.isLoading || cadetsQ.isLoading);
  const activeRole = ROLE_INFO[role];

  const switchRole = (next: Role) => {
    setRole(next); localStorage.setItem('as55-role', next); setPath(ROLE_INFO[next].path); setMobileNav(false);
  };
  const switchMode = (next: Mode) => {
    setMode(next); localStorage.setItem('as55-mode', next);
    setNotice(next === 'demo' ? 'Демо-режим включён. Все изменения останутся в этом браузере.' : 'Подключён режим базы данных. Действия отправляются в API.');
  };
  const toast = (text: string) => { setNotice(text); window.setTimeout(() => setNotice(''), 3600); };

  const submitLogin = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const password = String(new FormData(e.currentTarget).get('password') || '');
    loginStaff.mutate({ data: { password } }, {
      onSuccess: () => { void qc.invalidateQueries({ queryKey: getGetAutoSchool55SessionQueryKey() }); setModal(null); toast('Сеанс сотрудника открыт'); },
      onError: () => toast('Не удалось войти. Проверьте пароль и подключение.'),
    });
  };
  const createCadetSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const transmission = String(f.get('transmission') || 'MT') as 'MT' | 'AT';
    const payload = {
      contractNumber: String(f.get('contract') || ''),
      fullName: String(f.get('name') || ''),
      phone: String(f.get('phone') || ''),
      branchName: String(f.get('branch') || ''),
      groupNumber: String(f.get('group') || ''),
      transmission,
      totalHoursRequired: transmission === 'AT' ? 54 : 56,
      totalContractPrice: Number(f.get('price') || 0),
    };
    if (mode === 'demo') {
      setDemoCadetRows(rows => [{ ...payload, id: `demo-${Date.now()}`, hoursCompleted: 0, paidAmount: 0, isBlockedByDebt: false, medCertValid: false, medCertExpiresOn: null, internalTheoryPassed: false, examSubmittedAt: null, instructorId: null, createdAt: new Date().toISOString() }, ...rows]);
      toast('Курсант добавлен в локальный список');
    } else createCadet.mutate({ data: payload }, { onSuccess: () => { invalidateAll(qc); toast('Курсант создан'); }, onError: () => toast('Не удалось создать запись') });
    setModal(null);
  };
  const saveInstallment = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const cadetId = String(f.get('cadetId') || '');
    const cadet = cadets.find(c => c.id === cadetId);
    const entry: AutoSchool55Installment = { id: `demo-p-${Date.now()}`, cadetId, cadetName: cadet?.fullName ?? '', amountRub: Number(f.get('amount') || 0), dueDate: String(f.get('dueDate') || ''), paidAt: null, purpose: String(f.get('purpose') || ''), status: 'pending', createdAt: new Date().toISOString() };
    if (mode === 'demo') { setDemoPayments(rows => [entry, ...rows]); toast('График добавлен в демо-данные'); }
    else createInstallment.mutate({ data: { cadetId, amountRub: entry.amountRub, dueDate: entry.dueDate, purpose: entry.purpose } }, { onSuccess: () => { invalidateAll(qc); toast('Платёжный этап добавлен'); }, onError: () => toast('Не удалось сохранить этап') });
    setModal(null);
  };
  const decidePayment = (payment: AutoSchool55Installment, decision: 'confirmed' | 'rejected') => {
    if (mode === 'demo') {
      setDemoPayments(rows => rows.map(p => p.id === payment.id ? { ...p, status: decision } : p));
      if (decision === 'confirmed' && payment.status !== 'confirmed') {
        setDemoCadetRows(rows => rows.map(c => c.id === payment.cadetId
          ? { ...c, paidAmount: Math.min(c.totalContractPrice, c.paidAmount + payment.amountRub) }
          : c));
      }
      toast(decision === 'confirmed' ? 'Платёж отмечен подтверждённым в демо' : 'Запись отклонена в демо');
    }
    else decideInstallment.mutate({ installmentId: payment.id, data: { decision } }, { onSuccess: () => { invalidateAll(qc); toast('Решение сохранено'); }, onError: () => toast('Решение не сохранено') });
  };
  const reportPayment = (payment: AutoSchool55Installment) => {
    if (mode === 'demo') {
      setDemoPayments(rows => rows.map(p => p.id === payment.id ? { ...p, status: 'reported' } : p));
      toast('Отметка сохранена только в демо-режиме');
    } else {
      reportStudentPayment.mutate({ installmentId: payment.id }, {
        onSuccess: () => { invalidateAll(qc); toast('Отметка отправлена сотруднику на проверку'); },
        onError: () => toast('Не удалось отправить отметку об оплате'),
      });
    }
  };
  const book = (slot: AutoSchool55DrivingSlot) => {
    if (mode === 'demo') {
      setDemoSlotRows(rows => rows.map(s => s.id === slot.id ? { ...s, status: 'booked', cadetId: cadetForRole?.id ?? 'c-01', cadetName: cadetForRole?.fullName ?? 'Курсант демо' } : s));
      toast('Запись сохранена только в демо-режиме');
    } else if (role === 'cadet' && studentSessionQ.data?.authenticated) {
      bookStudentSlot.mutate({ data: { slotId: slot.id } }, { onSuccess: () => { invalidateAll(qc); void qc.invalidateQueries({ queryKey: getGetAutoSchool55StudentDashboardQueryKey() }); toast('Запрос на запись принят'); }, onError: () => toast('Не удалось записаться на занятие') });
    } else {
      const target = cadets[0];
      if (!target) return toast('Сначала выберите курсанта');
      bookSlot.mutate({ data: { cadetId: target.id, slotId: slot.id } }, { onSuccess: () => { invalidateAll(qc); toast('Запись создана'); }, onError: () => toast('Слот уже занят или недоступен') });
    }
  };
  const cancelBooking = (slot: AutoSchool55DrivingSlot) => {
    if (mode === 'demo') {
      setDemoSlotRows(rows => rows.map(s => s.id === slot.id
        ? { ...s, status: 'available', cadetId: null, cadetName: null }
        : s));
      toast('Запись отменена в демо-режиме');
    } else if (studentSessionQ.data?.authenticated) {
      cancelStudentSlot.mutate({ slotId: slot.id }, {
        onSuccess: () => {
          invalidateAll(qc);
          void qc.invalidateQueries({ queryKey: getGetAutoSchool55StudentDashboardQueryKey() });
          toast('Занятие отменено; окно снова доступно для записи');
        },
        onError: () => toast('Не удалось отменить занятие. Проверьте, осталось ли больше 12 часов.'),
      });
    }
  };
  const openComplete = (slot: AutoSchool55DrivingSlot) => { setSelectedLesson(slot); setConfirmationCode(''); setScanOpen(false); setModal('lesson'); };
  const finishLesson = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('confirmationCode') || confirmationCode);
    if (!selectedLesson) return;
    if (mode === 'demo') {
      setDemoSlotRows(rows => rows.map(s => s.id === selectedLesson.id ? { ...s, status: 'completed', completedAt: new Date().toISOString() } : s));
      if (selectedLesson.cadetId) {
        setDemoCadetRows(rows => rows.map(c => c.id === selectedLesson.cadetId
          ? { ...c, hoursCompleted: Math.min(c.totalHoursRequired, c.hoursCompleted + selectedLesson.academicHours) }
          : c));
      }
      toast('Занятие закрыто в демо-режиме');
    } else completeLesson.mutate({ data: { slotId: selectedLesson.id, confirmationCode: code } }, { onSuccess: () => { invalidateAll(qc); toast('Занятие подтверждено'); }, onError: () => toast('Подтверждение не принято. Проверьте QR-код.') });
    setModal(null);
  };
  const saveFuel = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const row = { instructorId: String(f.get('instructorId') || ''), shiftDate: new Date().toISOString().slice(0, 10), odometerStart: Number(f.get('start') || 0), odometerEnd: Number(f.get('end') || 0), fuelLiters: Number(f.get('liters') || 0) };
    if (mode === 'demo') {
      const distanceKm = row.odometerEnd - row.odometerStart;
      const norm = instructors.find(i => i.id === row.instructorId)?.fuelNormLPer100Km ?? 0;
      const expectedFuelLiters = Number((distanceKm * norm / 100).toFixed(2));
      setDemoFuelRows(rows => [{ ...row, id: `demo-f-${Date.now()}`, distanceKm, expectedFuelLiters, varianceLiters: Number((row.fuelLiters - expectedFuelLiters).toFixed(2)), createdAt: new Date().toISOString() }, ...rows]);
      toast('Смена закрыта локально');
    }
    else createFuel.mutate({ data: row }, { onSuccess: () => { invalidateAll(qc); toast('Показания смены сохранены'); }, onError: () => toast('Не удалось сохранить смену') });
    setModal(null);
  };
  const saveInstructor = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const data = { fullName: String(f.get('name') || ''), carModel: String(f.get('car') || ''), carPlate: String(f.get('plate') || ''), transmission: String(f.get('transmission') || 'MT') as 'MT' | 'AT', ratePerAcademicHour: Number(f.get('rate') || 700), fuelNormLPer100Km: Number(f.get('norm') || 8), isActive: true };
    if (mode === 'demo') {
      setDemoInstructorRows(rows => [{ ...data, id: `demo-i-${Date.now()}` }, ...rows]);
      toast('Инструктор добавлен локально');
    }
    else createInstructor.mutate({ data }, { onSuccess: () => { invalidateAll(qc); toast('Инструктор добавлен'); }, onError: () => toast('Не удалось добавить инструктора') });
    setCreateInstructorOpen(false);
  };
  const saveSlot = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const data = { instructorId: String(f.get('instructorId') || ''), slotStart: new Date(String(f.get('slotStart') || '')).toISOString(), academicHours: 2, meetingPoint: String(f.get('meetingPoint') || ''), lessonTopic: String(f.get('lessonTopic') || '') };
    if (mode === 'demo') {
      const i = instructors.find(x => x.id === data.instructorId) ?? demoInstructors[0];
      setDemoSlotRows(rows => [...rows, { ...data, id: `demo-s-${Date.now()}`, cadetId: null, status: 'available', completedAt: null, cadetName: null, instructorName: i.fullName, carModel: i.carModel, carPlate: i.carPlate }]);
      toast('Слот добавлен в демо-расписание');
    } else createSlot.mutate({ data }, { onSuccess: () => { invalidateAll(qc); toast('Слот создан'); }, onError: () => toast('Не удалось создать слот') });
    setCreateSlotOpen(false);
  };
  const handleTelegramLogin = () => {
    const initData = window.prompt('Вставьте initData Telegram Web App');
    if (!initData) return;
    loginCadet.mutate({ data: { initData } }, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getGetAutoSchool55StudentSessionQueryKey() }); void qc.invalidateQueries({ queryKey: getGetAutoSchool55StudentDashboardQueryKey() }); toast('Сеанс курсанта обновлён'); }, onError: () => toast('Не удалось подтвердить Telegram-сеанс') });
  };
  const printRoster = () => { setPrintRosterOpen(true); window.setTimeout(() => { document.body.classList.add('printing-roster'); window.print(); window.setTimeout(() => { document.body.classList.remove('printing-roster'); setPrintRosterOpen(false); }, 600); }, 50); };
  const showRecord = (id: string) => { setSelectedRecord(id); window.setTimeout(() => { document.body.classList.add('printing-record'); window.print(); window.setTimeout(() => document.body.classList.remove('printing-record'), 600); }, 900); };
  const markTheoryPassed = (cadetId: string) => {
    if (mode === 'demo') {
      setDemoCadetRows(rows => rows.map(c => c.id === cadetId ? { ...c, internalTheoryPassed: true } : c));
      toast('Теория отмечена сданной в демо-данных');
    } else {
      updateCadet.mutate({ cadetId, data: { internalTheoryPassed: true } }, { onSuccess: () => { invalidateAll(qc); toast('Результат теории обновлён'); }, onError: () => toast('Не удалось обновить результат теории') });
    }
  };

  const navItems = [
    { title: 'Рабочее пространство', links: [{ label: 'Курсант', href: '/', icon: UserRound, role: 'cadet' as Role }, { label: 'Инструктор', href: '/instructor', icon: CarFront, role: 'instructor' as Role }, { label: 'Методист', href: '/methodist', icon: ClipboardCheck, role: 'methodist' as Role }, { label: 'Директор', href: '/director', icon: LayoutDashboard, role: 'director' as Role }] },
  ];
  const pageTitle = path === '/' ? 'Обучение' : path === '/instructor' ? 'Рабочий день' : path === '/methodist' ? 'Учебный отдел' : 'Показатели школы';

  return <div className="app-shell flex">
    <aside className={`side-rail no-print fixed inset-y-0 left-0 z-40 flex w-[254px] flex-col px-4 py-5 text-slate-100 transition-transform md:translate-x-0 ${mobileNav ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="mb-8 flex items-center gap-3 px-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-white"><CarFront size={22}/></div>
        <div><div className="font-display text-[15px] font-extrabold tracking-tight">АвтоШкола 55</div><div className="mt-0.5 text-[10px] uppercase tracking-[.18em] text-slate-400">операционная система</div></div>
        <button data-testid="button-close-mobile-nav" className="ml-auto rounded-lg p-1 text-slate-400 md:hidden" onClick={() => setMobileNav(false)} aria-label="Закрыть меню"><X size={18}/></button>
      </div>
      <div className="mb-6 rounded-xl border border-slate-700/80 bg-slate-800/70 p-3">
        <div className="flex items-center justify-between"><span className="eyebrow text-slate-400">Режим данных</span><span className={`h-2 w-2 rounded-full ${mode === 'demo' ? 'bg-amber-400' : 'bg-emerald-400'}`}/></div>
        <div className="mt-2 grid grid-cols-2 rounded-lg bg-slate-900/70 p-1">
          <button data-testid="button-mode-demo" onClick={() => switchMode('demo')} className={`rounded-md py-1.5 text-[11px] font-bold ${mode === 'demo' ? 'bg-amber-300 text-slate-900' : 'text-slate-400'}`}>Демо</button>
          <button data-testid="button-mode-database" onClick={() => switchMode('database')} className={`rounded-md py-1.5 text-[11px] font-bold ${mode === 'database' ? 'bg-emerald-500 text-white' : 'text-slate-400'}`}>База данных</button>
        </div>
        <p data-testid="text-data-mode-description" className="mt-2 text-[10px] leading-4 text-slate-400">{mode === 'demo' ? 'Синтетические записи · сохраняются только в браузере' : configQ.data?.databaseEnabled ? 'Действия работают через API · доступны только реальные ответы сервера' : 'API подключён, но база данных не активна'}</p>
      </div>
      <div className="mb-2 px-3 eyebrow text-slate-500">Рабочие роли</div>
      <div className="space-y-1">
        {navItems[0].links.map(item => <button key={item.role} data-testid={`nav-role-${item.role}`} onClick={() => switchRole(item.role)} className={`nav-link ${role === item.role ? 'active' : ''}`}>
          <item.icon size={17}/><span>{item.label}</span>{role === item.role && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-400"/>}
        </button>)}
      </div>
      <div className="mt-auto">
        <div className="mb-3 rounded-xl border border-slate-700/80 p-3">
          <div className="flex items-center gap-2"><div className={`h-2 w-2 rounded-full ${staffAuthenticated ? 'bg-emerald-400' : 'bg-slate-500'}`}/><span className="text-xs font-semibold">{staffAuthenticated ? 'Сеанс сотрудника' : 'Сотрудник не вошёл'}</span></div>
          <button data-testid="button-staff-auth" className="mt-3 w-full rounded-lg border border-slate-600 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700" onClick={() => staffAuthenticated ? logoutStaff.mutate(undefined, { onSuccess: () => { void qc.invalidateQueries({ queryKey: getGetAutoSchool55SessionQueryKey() }); toast('Сеанс завершён'); } }) : setModal('login')}>
            {staffAuthenticated ? <><LogOut size={13} className="mr-1 inline"/>Выйти</> : 'Вход для сотрудников'}
          </button>
        </div>
        <div className="flex items-center gap-2 px-2 text-[10px] text-slate-500"><ShieldCheck size={13}/>Доступы и данные под контролем</div>
      </div>
    </aside>
    {mobileNav && <button className="no-print fixed inset-0 z-30 bg-slate-950/45 md:hidden" aria-label="Закрыть меню" onClick={() => setMobileNav(false)}/>}
    <main className="min-h-[100dvh] w-full md:ml-[254px]">
      <header className="no-print sticky top-0 z-20 flex min-h-[68px] items-center justify-between border-b border-[#e3eaec] bg-[#f7fafb]/95 px-4 backdrop-blur md:px-8">
        <div className="flex items-center gap-3">
          <button data-testid="button-open-mobile-nav" onClick={() => setMobileNav(true)} className="rounded-lg border border-slate-200 p-2 md:hidden" aria-label="Открыть меню"><Menu size={18}/></button>
          <div className="hidden text-xs text-slate-400 sm:block">АвтоШкола 55 <span className="mx-2 text-slate-300">/</span><span className="font-semibold text-slate-600">{pageTitle}</span></div>
        </div>
        <div className="flex items-center gap-2">
          <label className="relative hidden md:block"><Search className="absolute left-3 top-2.5 text-slate-400" size={15}/><input data-testid="input-global-search" className="field w-[220px] py-2 pl-9 text-xs" placeholder="Поиск по курсантам" value={search} onChange={e => setSearch(e.target.value)}/></label>
          <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2 py-1.5">
            <span className={`h-2 w-2 rounded-full ${mode === 'demo' ? 'bg-amber-400' : 'bg-emerald-500'}`}/>
            <span data-testid="text-current-mode" className="text-[11px] font-bold text-slate-600">{mode === 'demo' ? 'Демо-данные' : 'База данных'}</span>
          </div>
          <div className="hidden h-8 w-8 items-center justify-center rounded-full bg-[#d9eee7] text-xs font-bold text-emerald-800 sm:flex">{role === 'cadet' ? 'АМ' : role === 'instructor' ? 'АВ' : '55'}</div>
        </div>
      </header>
      <div className="mx-auto max-w-[1440px] px-4 pb-12 pt-6 md:px-8">
        {notice && <div data-testid="status-notice" className="no-print mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><CheckCircle2 size={16}/>{notice}<button aria-label="Закрыть сообщение" className="ml-auto" onClick={() => setNotice('')}><X size={15}/></button></div>}
        {mode === 'database' && !configQ.isLoading && <div data-testid="status-database-connection" className={`no-print mb-5 flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${configQ.data?.databaseEnabled ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}><Activity size={14}/>{configQ.data?.databaseEnabled ? 'База данных доступна. Показаны ответы API.' : 'Сервер сообщил, что база данных не активна. Показаны только доступные ответы API.'}</div>}
        {mode === 'database' && role !== 'cadet' && !staffAuthenticated && <div data-testid="status-staff-login-required" className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"><span>Рабочие данные и операции скрыты до входа сотрудника.</span><button data-testid="button-open-staff-login" onClick={() => setModal('login')} className="btn btn-quiet !py-1.5 text-[11px]">Войти сотруднику</button></div>}
        {mode === 'database' && [dashboardQ, cadetsQ, instructorsQ, slotsQ, readinessQ, installmentsQ, fuelQ, payrollQ].some(q => q.isError) && <div data-testid="status-api-error" className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"><span>Часть данных не загрузилась из API. Никакие операции не отмечены как успешные.</span><button data-testid="button-retry-api" onClick={() => { void dashboardQ.refetch(); void cadetsQ.refetch(); void instructorsQ.refetch(); void slotsQ.refetch(); void readinessQ.refetch(); void installmentsQ.refetch(); void fuelQ.refetch(); void payrollQ.refetch(); }} className="btn btn-quiet !py-1.5 text-[11px]">Повторить</button></div>}
        <div className="fade-up">
          {path === '/' && <CadetPage cadets={cadets} slots={slots} studentSlots={studentDash?.upcomingSlots ?? []} installments={installments} cadet={studentDash?.cadet ?? cadetForRole} mode={mode} studentSession={studentSessionQ.data} studentQr={studentQrQ.data} telegramAvailable={Boolean(configQ.data?.telegramAvailable)} onBook={book} onCancelSlot={cancelBooking} onTelegram={handleTelegramLogin} onReportPayment={reportPayment} onRefreshQr={() => void studentQrQ.refetch()} search={search || searchFilter} onSearch={setSearchFilter} isLoading={sourcePending} error={mode === 'database' && !!cadetsQ.error} onRetry={() => void cadetsQ.refetch()} />}
          {path === '/instructor' && <InstructorPage slots={slots} instructors={instructors} fuelLogs={fuelLogs} onComplete={openComplete} onShift={() => setModal('fuel')} onNewSlot={() => setCreateSlotOpen(true)} isLoading={mode === 'database' && slotsQ.isLoading} />}
          {path === '/methodist' && <MethodistPage cadets={cadets} readiness={readiness} search={search} onSearch={setSearch} onPrint={printRoster} onRecord={showRecord} onAddCadet={() => setModal('createCadet')} onInstallment={() => setModal('installment')} onCreateInstructor={() => setCreateInstructorOpen(true)} onTheoryPassed={markTheoryPassed} isLoading={mode === 'database' && cadetsQ.isLoading} />}
          {path === '/director' && <DirectorPage dashboard={dashboard} payroll={payroll} readiness={readiness} fuelLogs={fuelLogs} installments={installments} onReview={decidePayment} onNewInstallment={() => setModal('installment')} isLoading={sourcePending} />}
        </div>
        {selectedRecord && <div className="print-area mt-6 hidden" data-testid="print-driving-record">
          <div className="mb-5 border-b-2 border-slate-800 pb-4"><div className="eyebrow">АвтоШкола 55 · Омск</div><h1 className="mt-2 text-2xl font-bold">Индивидуальная карточка учёта вождения</h1></div>
          {mode === 'demo' ? <><p className="mb-4"><b>{cadets.find(c => c.id === selectedRecord)?.fullName ?? 'Курсант демо'}</b> · договор {cadets.find(c => c.id === selectedRecord)?.contractNumber ?? '—'} · группа {cadets.find(c => c.id === selectedRecord)?.groupNumber ?? '—'}</p><div className="border p-3 text-sm text-slate-600">Локальные демо-данные не содержат подтверждённых занятий. Записи сервера не подменяются.</div></> : recordQ.data ? <><p className="mb-4"><b>{recordQ.data.cadet.fullName}</b> · договор {recordQ.data.cadet.contractNumber} · группа {recordQ.data.cadet.groupNumber}</p><div className="overflow-hidden border"><table className="w-full text-left text-xs"><thead><tr><th>Дата и время</th><th>Занятие</th><th>Автомобиль</th><th>Часы</th><th>Подтверждение</th></tr></thead><tbody>{recordQ.data.completedLessons.map(l => <tr key={l.id}><td>{new Date(l.slotStart).toLocaleString('ru-RU')}</td><td>{l.lessonTopic || l.meetingPoint}</td><td>{l.carModel} · {l.carPlate}</td><td>{l.academicHours}</td><td>{l.confirmed ? 'Подтверждено' : 'Ожидает'}</td></tr>)}</tbody></table></div></> : <p>Загрузка записи…</p>}
        </div>}
      </div>
    </main>
    {printRosterOpen && <section className="roster-print" data-testid="print-gibdd-roster"><div className="eyebrow">АвтоШкола 55 · Омск</div><h1 className="mt-2 text-2xl font-bold">Список курсантов, допущенных к экзамену ГИБДД</h1><p className="mb-5 mt-2 text-sm text-slate-500">Реестр сформирован по четырём обязательным условиям готовности.</p><table className="w-full border-collapse text-left text-xs"><thead><tr className="border-b-2 border-slate-700"><th className="p-2">№</th><th className="p-2">Договор</th><th className="p-2">Курсант</th><th className="p-2">Филиал / группа</th><th className="p-2">Часы</th><th className="p-2">Медсправка</th></tr></thead><tbody>{readiness.filter(r => r.eligible).map((r, index) => <tr key={r.cadetId} className="border-b"><td className="p-2">{index + 1}</td><td className="p-2">{r.contractNumber}</td><td className="p-2">{r.fullName}</td><td className="p-2">{r.branchName} · {r.groupNumber}</td><td className="p-2">{r.hoursCompleted}/{r.hoursRequired}</td><td className="p-2">{r.medCertExpiresOn ? dateLabel(r.medCertExpiresOn) : '—'}</td></tr>)}</tbody></table><div className="mt-6 text-xs text-slate-500">Всего допущено: {readiness.filter(r => r.eligible).length} · {new Date().toLocaleDateString('ru-RU')}</div></section>}
    {modal && <Modal title={modal === 'login' ? 'Вход сотрудника' : modal === 'createCadet' ? 'Новый курсант' : modal === 'installment' ? 'Новый этап оплаты' : modal === 'fuel' ? 'Закрытие смены' : 'Подтверждение занятия'} onClose={() => setModal(null)}>
      {modal === 'login' && <form onSubmit={submitLogin} className="space-y-4"><p className="text-sm text-slate-500">Введите пароль, заданный для сотрудников школы.</p><Field label="Пароль" name="password" type="password" required autoFocus/><button data-testid="button-submit-staff-login" className="btn btn-primary w-full" disabled={loginStaff.isPending}>{loginStaff.isPending ? 'Проверяем…' : 'Войти'}</button>{!configQ.data?.staffPasswordConfigured && <p className="text-xs text-amber-700">Пароль сотрудника ещё не настроен на сервере.</p>}</form>}
      {modal === 'createCadet' && <form onSubmit={createCadetSubmit} className="space-y-3"><Field label="Номер договора" name="contract" required/><Field label="Фамилия и имя" name="name" required/><Field label="Телефон" name="phone" required/><div className="grid grid-cols-2 gap-3"><Field label="Филиал" name="branch" required/><Field label="Группа" name="group" required/></div><label className="block text-xs font-semibold text-slate-600">Коробка передач<select data-testid="select-cadet-transmission" className="field mt-1.5" name="transmission"><option value="MT">Механика · 56 часов</option><option value="AT">Автомат · 54 часа</option></select></label><Field label="Стоимость договора, ₽" name="price" type="number" required/><button data-testid="button-submit-new-cadet" className="btn btn-primary w-full">Добавить курсанта</button></form>}
      {modal === 'installment' && <form onSubmit={saveInstallment} className="space-y-3"><label className="block text-xs font-semibold text-slate-600">Курсант<select className="field mt-1" name="cadetId" required>{cadets.map(c => <option key={c.id} value={c.id}>{c.fullName} · {c.contractNumber}</option>)}</select></label><Field label="Сумма, ₽" name="amount" type="number" required/><Field label="Срок оплаты" name="dueDate" type="date" required/><Field label="Назначение" name="purpose" required defaultValue="Оплата обучения"/><button data-testid="button-submit-installment" className="btn btn-primary w-full">Сохранить этап</button><p className="text-[11px] text-slate-400">Создание этапа не означает, что оплата получена.</p></form>}
      {modal === 'fuel' && <form onSubmit={saveFuel} className="space-y-3"><label className="block text-xs font-semibold text-slate-600">Инструктор<select className="field mt-1" name="instructorId">{instructors.map(i => <option key={i.id} value={i.id}>{i.fullName} · {i.carModel}</option>)}</select></label><div className="grid grid-cols-2 gap-3"><Field label="Одометр в начале, км" name="start" type="number" required/><Field label="Одометр в конце, км" name="end" type="number" required/></div><Field label="Заправлено, л" name="liters" type="number" step="0.1" required/><button data-testid="button-close-shift" className="btn btn-primary w-full">Сохранить показания</button></form>}
      {modal === 'lesson' && <form onSubmit={finishLesson} className="space-y-4">
        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"><div className="font-bold">{selectedLesson?.cadetName || 'Курсант не указан'}</div><div className="mt-1 text-xs">{selectedLesson ? `${timeLabel(selectedLesson.slotStart)} · ${selectedLesson.lessonTopic || 'Практическое вождение'}` : ''}</div></div>
        <label className="block text-xs font-semibold text-slate-600">Код подтверждения QR<input data-testid="input-qr-confirmation-code" className="field mt-1" name="confirmationCode" value={confirmationCode} onChange={e => setConfirmationCode(e.target.value)} required minLength={mode === 'demo' ? 1 : 16} placeholder="Отсканируйте QR или введите код"/></label>
        {scanOpen && <CameraQrScanner onDetected={setConfirmationCode}/>}
        <button type="button" data-testid="button-scan-qr" onClick={() => setScanOpen(value => !value)} className="btn btn-quiet w-full"><QrCode size={15}/>{scanOpen ? 'Скрыть сканер' : 'Сканировать камерой'}</button>
        <p className="text-xs text-slate-500">Урок спишет часы только после проверки одноразового QR-кода курсанта. В демо-режиме подпись QR не проверяется.</p>
        <button data-testid="button-confirm-driving-lesson" className="btn btn-primary w-full">Подтвердить и закрыть занятие</button>
      </form>}
    </Modal>}
    {createInstructorOpen && <Modal title="Новый инструктор" onClose={() => setCreateInstructorOpen(false)}><form onSubmit={saveInstructor} className="space-y-3"><Field label="Фамилия и имя" name="name" required/><Field label="Автомобиль" name="car" required/><Field label="Госномер" name="plate" required/><label className="block text-xs font-semibold">Коробка<select name="transmission" className="field mt-1"><option value="MT">Механика</option><option value="AT">Автомат</option></select></label><div className="grid grid-cols-2 gap-3"><Field label="Ставка за ак. час, ₽" name="rate" type="number"/><Field label="Норма топлива, л/100 км" name="norm" type="number" step="0.1"/></div><button data-testid="button-submit-instructor" className="btn btn-primary w-full">Добавить инструктора</button></form></Modal>}
    {createSlotOpen && <Modal title="Новый слот вождения" onClose={() => setCreateSlotOpen(false)}><form onSubmit={saveSlot} className="space-y-3"><label className="block text-xs font-semibold">Инструктор<select name="instructorId" className="field mt-1">{instructors.map(i => <option key={i.id} value={i.id}>{i.fullName} · {i.carModel}</option>)}</select></label><Field label="Дата и время" name="slotStart" type="datetime-local" required/><label className="block text-xs font-semibold">Место встречи<select name="meetingPoint" className="field mt-1" required><option>Автодром на Волгоградской</option><option>КДЦ Маяковский</option></select></label><Field label="Тема занятия" name="lessonTopic"/><button data-testid="button-submit-slot" className="btn btn-primary w-full">Создать слот · 2 ак. часа</button></form></Modal>}
  </div>;
}

function PageHeading({ kicker, title, detail, action }: { kicker: string; title: string; detail: string; action?: ReactNode }) {
  return <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><div className="eyebrow">{kicker}</div><h1 className="font-display mt-2 text-[28px] font-extrabold tracking-[-.04em] text-[#1e293b] sm:text-[34px]">{title}</h1><p className="mt-1 text-sm text-slate-500">{detail}</p></div>{action}</div>;
}
function Stat({ label, value, note, icon: Icon, tone = 'green', testId }: { label: string; value: string; note: string; icon: typeof WalletCards; tone?: 'green'|'gold'|'navy'|'red'; testId: string }) {
  const tones = { green: 'bg-emerald-50 text-emerald-700', gold: 'bg-amber-50 text-amber-700', navy: 'bg-slate-100 text-slate-700', red: 'bg-rose-50 text-rose-700' };
  return <div className="panel p-4 sm:p-5"><div className="flex items-start justify-between"><span className="text-xs font-semibold text-slate-500">{label}</span><span className={`rounded-lg p-2 ${tones[tone]}`}><Icon size={16}/></span></div><div data-testid={testId} className="font-display mt-4 text-[25px] font-extrabold tracking-tight text-slate-800">{value}</div><div className="mt-1 text-[11px] text-slate-400">{note}</div></div>;
}
function Skeleton({ rows = 3 }: { rows?: number }) {
  return <div data-testid="loading-skeleton" className="space-y-3">{Array.from({ length: rows }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-200/70"/>)}</div>;
}
function Empty({ title, text }: { title: string; text: string }) {
  return <div data-testid="empty-state" className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-5 py-10 text-center"><div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-400"><CircleHelp size={20}/></div><div className="text-sm font-bold text-slate-700">{title}</div><p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">{text}</p></div>;
}
function Field({ label, ...props }: { label: string; name: string; type?: string; required?: boolean; placeholder?: string; step?: string; minLength?: number; autoFocus?: boolean; defaultValue?: string }) {
  return <label className="block text-xs font-semibold text-slate-600">{label}<input data-testid={`input-${props.name}`} className="field mt-1.5" {...props}/></label>;
}
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 sm:items-center sm:p-5" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}><div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl"><div className="mb-5 flex items-center justify-between"><h2 className="font-display text-lg font-extrabold">{title}</h2><button data-testid="button-modal-close" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Закрыть"><X size={18}/></button></div>{children}</div></div>;
}

function CameraQrScanner({ onDetected }: { onDetected: (value: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState('Подготовка камеры…');
  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let animationFrame = 0;
    type NativeDetector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
    type NativeDetectorConstructor = new (options: { formats: string[] }) => NativeDetector;
    const Detector = (window as Window & { BarcodeDetector?: NativeDetectorConstructor }).BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setMessage('Встроенное сканирование недоступно в этом браузере. Введите код вручную.');
      return;
    }
    const detector = new Detector({ formats: ['qr_code'] });
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then(async (media) => {
        stream = media;
        const video = videoRef.current;
        if (!video || stopped) return;
        video.srcObject = media;
        await video.play();
        setMessage('Наведите камеру на QR-код курсанта');
        const scan = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const [result] = await detector.detect(videoRef.current);
            if (result?.rawValue) {
              onDetected(result.rawValue);
              return;
            }
          } catch {
            setMessage('Не удалось прочитать код. Держите QR в рамке и попробуйте ещё раз.');
          }
          animationFrame = requestAnimationFrame(() => void scan());
        };
        animationFrame = requestAnimationFrame(() => void scan());
      })
      .catch(() => setMessage('Нет доступа к камере. Разрешите доступ или введите код вручную.'));
    return () => {
      stopped = true;
      cancelAnimationFrame(animationFrame);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [onDetected]);
  return <div className="rounded-xl border border-slate-200 bg-slate-50 p-3"><video ref={videoRef} className="mx-auto max-h-64 w-full rounded-lg bg-slate-900 object-cover" playsInline muted aria-label="Камера для сканирования QR-кода"/><p className="mt-2 text-center text-xs text-slate-500">{message}</p></div>;
}

function CadetPage({ cadets, slots, studentSlots, installments, cadet, mode, studentSession, studentQr, telegramAvailable, onBook, onCancelSlot, onTelegram, onReportPayment, onRefreshQr, search, onSearch, isLoading, error, onRetry }: { cadets: AutoSchool55Cadet[]; slots: AutoSchool55DrivingSlot[]; studentSlots: AutoSchool55DrivingSlot[]; installments: AutoSchool55Installment[]; cadet?: AutoSchool55Cadet; mode: Mode; studentSession?: { authenticated: boolean; displayName: string | null } | null; studentQr?: { token: string; expiresAt: string } | null; telegramAvailable: boolean; onBook: (s: AutoSchool55DrivingSlot) => void; onCancelSlot: (s: AutoSchool55DrivingSlot) => void; onTelegram: () => void; onReportPayment: (payment: AutoSchool55Installment) => void; onRefreshQr: () => void; search: string; onSearch: (s: string) => void; isLoading: boolean; error: boolean; onRetry: () => void }) {
  if (mode === 'database' && !studentSession?.authenticated) {
    return <div>
      <PageHeading kicker="Личный кабинет · курсант" title="Войдите в кабинет" detail="Доступ к прогрессу, расписанию и оплатам открыт только владельцу карточки."/>
      <section className="panel mt-5 max-w-2xl p-6 sm:p-8">
        <div className="eyebrow">Защищённый доступ</div>
        <h2 className="font-display mt-2 text-xl font-extrabold text-slate-800">Данные обучения не показываются до подтверждения личности</h2>
        <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">{telegramAvailable ? 'Откройте этот кабинет внутри Telegram и подтвердите вход через бота автошколы.' : 'Вход курсантов через Telegram ещё не настроен. Сейчас можно проверить синтетический интерфейс в демо-режиме.'}</p>
        {telegramAvailable
          ? <button data-testid="button-telegram-login" onClick={onTelegram} className="btn btn-primary mt-5"><UserRound size={15}/>Войти через Telegram</button>
          : <div className="mt-5 inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800"><ShieldCheck size={14}/>Телеграм-интеграция не активирована</div>}
      </section>
    </div>;
  }
  const mine = cadet ?? demoCadets[0];
  const due = Math.max(0, mine.totalContractPrice - mine.paidAmount);
  const progress = Math.min(100, Math.round((mine.hoursCompleted / Math.max(1, mine.totalHoursRequired)) * 100));
  const ownBookedSlots = (mode === 'demo' ? slots : studentSlots)
    .filter(slot => slot.status === 'booked' && slot.cadetId === mine.id && new Date(slot.slotStart).getTime() > Date.now())
    .sort((a, b) => new Date(a.slotStart).getTime() - new Date(b.slotStart).getTime());
  const filtered = slots.filter(s => s.status === 'available' && new Date(s.slotStart) > new Date()).slice(0, 4);
  const paymentsMine = installments.filter(p => p.cadetId === mine.id);
  const allCadets = search ? cadets.filter(c => c.fullName.toLowerCase().includes(search.toLowerCase()) || c.contractNumber.toLowerCase().includes(search.toLowerCase())) : [];
  return <div className="print-area">
    <PageHeading kicker="Личный кабинет · обучение" title={`Здравствуйте, ${mine.fullName.split(' ')[0]}`} detail="Ваш прогресс, ближайшие занятия и важные даты в одном месте." action={<div className="flex gap-2"><button data-testid="button-telegram-login" disabled={!telegramAvailable || mode === 'demo'} onClick={onTelegram} className="btn btn-quiet disabled:cursor-not-allowed disabled:opacity-50"><UserRound size={15}/>{studentSession?.authenticated ? 'Telegram подключён' : telegramAvailable ? 'Войти через Telegram' : 'Telegram не подключён'}</button></div>}/>
    {error && <div data-testid="status-cadets-error" className="mb-4 flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">Не удалось загрузить список курсантов. Проверьте соединение.<button className="btn btn-quiet" onClick={onRetry}>Повторить</button></div>}
    {search && <div className="panel mb-4 p-4"><div className="mb-2 text-xs font-bold text-slate-500">Результаты поиска</div>{allCadets.length ? allCadets.map(c => <div key={c.id} data-testid={`search-cadet-${c.id}`} className="flex justify-between border-t py-2 text-sm"><span>{c.fullName}</span><span className="text-slate-500">{c.contractNumber}</span></div>) : <div className="text-sm text-slate-500">Совпадений нет</div>}</div>}
    <div className="grid gap-4 lg:grid-cols-[1.45fr_.85fr]">
      <section className="panel-dark relative overflow-hidden p-5 sm:p-7">
        <div className="absolute -right-8 -top-12 h-52 w-52 rounded-full border border-white/10"/><div className="absolute -right-2 top-5 h-36 w-36 rounded-full border border-white/10"/>
        <div className="relative flex flex-col justify-between gap-6 sm:flex-row sm:items-start"><div><div className="eyebrow text-emerald-300">Текущий этап</div><h2 className="font-display mt-2 text-2xl font-extrabold tracking-tight">Практика вождения</h2><div className="mt-2 text-xs text-slate-300">Договор {mine.contractNumber} <span className="mx-2 text-slate-600">/</span> группа {mine.groupNumber}</div></div><div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-right"><div className="eyebrow text-slate-400">Пройдено</div><div data-testid="value-hours-completed" className="mono mt-1 text-xl font-semibold">{mine.hoursCompleted}<span className="text-xs text-slate-400"> / {mine.totalHoursRequired} ч</span></div></div></div>
        <div className="relative mt-7"><div className="mb-2 flex justify-between text-[11px] text-slate-300"><span>Прогресс практических занятий</span><span data-testid="value-hours-progress">{progress}%</span></div><div className="h-2 overflow-hidden rounded-full bg-slate-700"><div className="bar-fill h-full" style={{ width: `${progress}%` }}/></div></div>
        <div className="relative mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[11px] text-slate-300"><span className="flex items-center gap-2"><span className={`h-1.5 w-1.5 rounded-full ${mine.internalTheoryPassed ? 'bg-emerald-400' : 'bg-amber-400'}`}/>{mine.internalTheoryPassed ? 'Теория сдана' : 'Теория не сдана'}</span><span className="flex items-center gap-2"><span className={`h-1.5 w-1.5 rounded-full ${mine.medCertValid ? 'bg-emerald-400' : 'bg-amber-400'}`}/>Медсправка до {mine.medCertExpiresOn ? dateLabel(mine.medCertExpiresOn) : 'не указана'}</span></div>
      </section>
      <section className="panel flex flex-col justify-between p-5"><div><div className="flex items-start justify-between"><div><div className="eyebrow">Оплата обучения</div><div data-testid="value-balance-due" className="font-display mt-3 text-3xl font-extrabold tracking-tight text-slate-800">{money(due)}</div><div className="mt-1 text-xs text-slate-500">Остаток по договору</div></div><div className="rounded-xl bg-emerald-50 p-3 text-emerald-700"><WalletCards size={19}/></div></div><div className="mt-5"><div className="mb-2 flex justify-between text-[11px] text-slate-500"><span>Оплачено {money(mine.paidAmount)}</span><span>{Math.round(100 * mine.paidAmount / Math.max(mine.totalContractPrice, 1))}%</span></div><div className="bar-track"><div className="bar-fill" style={{ width: `${100 * mine.paidAmount / Math.max(mine.totalContractPrice, 1)}%` }}/></div></div></div><div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs"><span className="text-slate-500">Следующий платёж</span><span data-testid="text-next-payment" className="font-bold text-slate-700">{mine.nextPaymentDue ? dateLabel(mine.nextPaymentDue) : 'Нет назначенного'}</span></div></section>
    </div>
    {ownBookedSlots.length > 0 && <section className="panel mt-5 overflow-hidden"><div className="border-b border-slate-100 p-5"><div className="eyebrow">Ваше расписание</div><h2 className="font-display mt-1 text-lg font-extrabold">Запланированные занятия</h2></div><div className="divide-y divide-slate-100">{ownBookedSlots.map(slot => {
      const canCancel = new Date(slot.slotStart).getTime() - Date.now() >= 12 * 60 * 60 * 1000;
      return <div key={slot.id} data-testid={`card-booked-slot-${slot.id}`} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"><div className="w-[112px] shrink-0"><div className="mono text-sm font-semibold text-slate-800">{timeLabel(slot.slotStart)}</div><div className="text-[10px] text-slate-400">{dateLabel(slot.slotStart)}</div></div><div className="min-w-0 flex-1"><div className="text-sm font-bold text-slate-700">{slot.lessonTopic || 'Практическое вождение'}</div><div className="mt-1 text-[11px] text-slate-500">{slot.instructorName} · {slot.carModel} · {slot.academicHours} ак. часа</div><div className="mt-1 text-[10px] text-slate-400">{slot.meetingPoint}</div></div><button data-testid={`button-cancel-slot-${slot.id}`} disabled={!canCancel} title={canCancel ? 'Отмена доступна не позднее чем за 12 часов' : 'За 12 часов до начала отмена закрывается'} className="btn btn-quiet shrink-0 disabled:cursor-not-allowed disabled:opacity-50" onClick={() => onCancelSlot(slot)}>{canCancel ? 'Отменить запись' : 'Отмена закрыта'}</button></div>;
    })}</div><p className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-[10px] text-slate-500">Изменить или отменить запись можно не позднее чем за 12 часов до начала занятия.</p></section>}
    <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_.85fr]">
      <section className="panel p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><div><div className="eyebrow">Свободные окна</div><h2 className="font-display mt-1 text-lg font-extrabold">Записаться на вождение</h2></div><span className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><CalendarDays size={17}/></span></div>
        {isLoading ? <Skeleton rows={3}/> : filtered.length ? <div className="divide-y divide-slate-100">{filtered.map(slot => <div key={slot.id} data-testid={`card-available-slot-${slot.id}`} className="flex flex-col gap-3 py-3 first:pt-0 sm:flex-row sm:items-center"><div className="w-[76px] shrink-0"><div className="mono text-sm font-semibold text-slate-800">{timeLabel(slot.slotStart)}</div><div className="text-[10px] text-slate-400">{dateLabel(slot.slotStart)}</div></div><div className="min-w-0 flex-1"><div className="text-sm font-bold text-slate-700">{slot.lessonTopic || 'Практическое вождение'}</div><div className="mt-1 text-[11px] text-slate-500">{slot.instructorName} · {slot.carModel} · {slot.academicHours} ак. часа</div><div className="mt-1 text-[10px] text-slate-400">{slot.meetingPoint}</div></div><button data-testid={`button-book-slot-${slot.id}`} className="btn btn-primary shrink-0" onClick={() => onBook(slot)}>Записаться <ArrowRight size={14}/></button></div>)}</div> : <Empty title="Свободных окон пока нет" text="Новые занятия появятся здесь, как только методист добавит их в расписание."/>}
      </section>
      <section className="panel p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><div><div className="eyebrow">Платёжный график</div><h2 className="font-display mt-1 text-lg font-extrabold">Ближайшие этапы</h2></div><CreditCard size={18} className="text-slate-400"/></div>
        {paymentsMine.length ? <div className="space-y-3">{paymentsMine.map(p => <div key={p.id} data-testid={`row-installment-${p.id}`} className="flex flex-col gap-3 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between"><div><div className="text-xs font-bold text-slate-700">{p.purpose}</div><div className="mt-1 text-[10px] text-slate-400">Срок {dateLabel(p.dueDate)}</div></div><div className="flex items-center justify-between gap-3 sm:justify-end"><div className="text-right"><div className="mono text-sm font-semibold">{money(p.amountRub)}</div><span data-testid={`status-installment-${p.id}`} className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[9px] font-bold ${p.status === 'overdue' ? 'bg-rose-100 text-rose-700' : p.status === 'confirmed' ? 'bg-emerald-100 text-emerald-700' : p.status === 'reported' ? 'bg-sky-100 text-sky-700' : p.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700'}`}>{p.status === 'overdue' ? 'Просрочен' : p.status === 'confirmed' ? 'Подтверждён' : p.status === 'reported' ? 'На проверке' : p.status === 'rejected' ? 'Нужна связь с офисом' : 'Ожидает оплаты'}</span></div>{(mode === 'demo' || studentSession?.authenticated) && (p.status === 'pending' || p.status === 'overdue') && <button data-testid={`button-report-payment-${p.id}`} onClick={() => onReportPayment(p)} className="btn btn-quiet !py-2 text-[10px]">Я оплатил</button>}</div></div>)}</div> : <Empty title="Платёжных этапов нет" text="При появлении начислений они отобразятся в этом списке."/>}
      </section>
    </div>
    <section className="panel mt-5 flex flex-col items-center justify-between gap-4 p-4 sm:flex-row sm:p-5"><div className="flex items-center gap-3 self-start"><div className="rounded-lg bg-emerald-50 p-2 text-emerald-700"><QrCode size={17}/></div><div><div className="text-sm font-bold">Подтверждение занятия</div><div className="text-xs text-slate-500">{studentQr?.expiresAt ? `Одноразовый QR действует до ${timeLabel(studentQr.expiresAt)}` : mode === 'demo' ? 'Демо-код не подтверждает занятие в базе' : 'Войдите через Telegram и выберите ближайшее занятие'}</div></div></div><div className="flex flex-col items-center gap-2 sm:flex-row">{studentQr?.token ? <QRCodeSVG data-testid="qr-student-confirmation" value={studentQr.token} size={144} level="M" includeMargin className="rounded-lg bg-white p-2"/> : mode === 'demo' ? <QRCodeSVG data-testid="qr-demo-confirmation" value={`DEMO:${mine.id}`} size={144} level="M" includeMargin className="rounded-lg bg-white p-2"/> : <div className="flex h-[144px] w-[144px] items-center justify-center rounded-lg border border-dashed border-slate-300 text-center text-xs text-slate-400">QR появится после входа и записи</div>}{studentSession?.authenticated && <button data-testid="button-refresh-student-qr" onClick={onRefreshQr} className="btn btn-quiet !py-2 text-xs">Обновить QR</button>}{mode === 'demo' && <span className="rounded-full bg-amber-100 px-2 py-1 text-[9px] font-bold text-amber-800">ДЕМО</span>}</div></section>
  </div>;
}

function InstructorPage({ slots, instructors, fuelLogs, onComplete, onShift, onNewSlot, isLoading }: { slots: AutoSchool55DrivingSlot[]; instructors: AutoSchool55Instructor[]; fuelLogs: AutoSchool55FuelLog[]; onComplete: (s: AutoSchool55DrivingSlot) => void; onShift: () => void; onNewSlot: () => void; isLoading: boolean }) {
  const todaySlots = slots.filter(s => new Date(s.slotStart).toDateString() === new Date().toDateString()).sort((a, b) => a.slotStart.localeCompare(b.slotStart));
  const booked = todaySlots.filter(s => s.status === 'booked');
  const completed = todaySlots.filter(s => s.status === 'completed');
  const currentInstructor = instructors[0];
  const myFuel = fuelLogs.filter(f => f.instructorId === currentInstructor?.id);
  return <div><PageHeading kicker="Инструктор · смена сегодня" title="На маршруте — по плану" detail={`${new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())} · ${currentInstructor?.fullName ?? 'Инструктор'}`} action={<div className="flex gap-2"><button data-testid="button-create-driving-slot" onClick={onNewSlot} className="btn btn-quiet"><CalendarDays size={15}/>Добавить слот</button><button data-testid="button-open-close-shift" onClick={onShift} className="btn btn-primary"><Gauge size={15}/>Закрыть смену</button></div>}/>
    <div className="grid gap-4 sm:grid-cols-3"><Stat label="Занятия сегодня" value={`${booked.length + completed.length}`} note={`${completed.length} завершено · ${booked.length} впереди`} icon={CalendarDays} testId="value-instructor-lessons"/><Stat label="Часов за день" value={`${todaySlots.reduce((n, s) => n + s.academicHours, 0)} ак. ч`} note="По расписанию" icon={Clock3} tone="navy" testId="value-instructor-hours"/><Stat label="Автомобиль" value={currentInstructor?.carModel ?? 'Не назначен'} note={currentInstructor ? `${currentInstructor.carPlate} · ${currentInstructor.transmission === 'AT' ? 'автомат' : 'механика'}` : 'Добавьте инструктора'} icon={CarFront} tone="gold" testId="value-instructor-car"/></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.3fr_.7fr]">
      <section className="panel p-5 sm:p-6"><div className="mb-5 flex items-center justify-between"><div><div className="eyebrow">План дня</div><h2 className="font-display mt-1 text-lg font-extrabold">Занятия и подтверждения</h2></div><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500">{todaySlots.length} слота</span></div>
      {isLoading ? <Skeleton/> : todaySlots.length ? <div className="relative space-y-3 before:absolute before:bottom-3 before:left-[37px] before:top-3 before:w-px before:bg-slate-200">{todaySlots.map(s => <div key={s.id} data-testid={`card-instructor-slot-${s.id}`} className="relative flex gap-4 rounded-xl border border-slate-100 bg-white p-3"><div className="mono z-10 w-[48px] shrink-0 bg-white pt-1 text-[11px] font-semibold text-slate-500">{timeLabel(s.slotStart)}</div><div className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${s.status === 'completed' ? 'bg-emerald-500' : 'bg-amber-400'}`}/><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-2"><div><div className="text-sm font-bold text-slate-800">{s.cadetName || 'Свободное окно'}</div><div className="mt-1 text-xs text-slate-500">{s.lessonTopic || 'Практическое вождение'} · {s.academicHours} ак. часа</div><div className="mt-1 text-[10px] text-slate-400">{s.meetingPoint}</div></div><div className="flex items-center gap-2"><span data-testid={`status-slot-${s.id}`} className={`rounded-full px-2 py-1 text-[9px] font-bold ${s.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : s.status === 'booked' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-500'}`}>{s.status === 'completed' ? 'Завершено' : s.status === 'booked' ? 'Ожидает QR' : 'Свободно'}</span>{s.status === 'booked' && <button data-testid={`button-complete-lesson-${s.id}`} onClick={() => onComplete(s)} className="btn btn-primary !px-2.5 !py-1.5 text-[10px]"><QrCode size={13}/>QR</button>}</div></div></div></div>)}</div> : <Empty title="На сегодня занятий нет" text="Добавьте свободные окна в расписание или переключитесь на другой день."/>}</section>
      <section className="space-y-5"><div className="panel p-5"><div className="eyebrow">Транспорт</div><div className="mt-3 flex items-center gap-3"><div className="rounded-xl bg-slate-100 p-3 text-slate-600"><CarFront size={20}/></div><div><div className="font-display font-extrabold">{currentInstructor?.carModel ?? 'Автомобиль не назначен'}</div><div data-testid="text-car-plate" className="mono mt-1 text-xs text-slate-500">{currentInstructor?.carPlate ?? '—'}</div></div></div><div className="mt-4 grid grid-cols-2 gap-2 border-t pt-3 text-[11px]"><div className="text-slate-500">Трансмиссия</div><div className="text-right font-semibold">{currentInstructor?.transmission === 'AT' ? 'Автомат' : 'Механика'}</div><div className="text-slate-500">Норма топлива</div><div data-testid="text-fuel-norm" className="text-right font-semibold">{currentInstructor?.fuelNormLPer100Km ?? '—'} л / 100 км</div></div></div>
      <div className="panel p-5"><div className="mb-3 flex items-center justify-between"><div><div className="eyebrow">Контроль топлива</div><div className="font-display mt-1 font-extrabold">Последняя смена</div></div><Fuel size={17} className="text-amber-600"/></div>{myFuel[0] ? <div data-testid={`fuel-log-${myFuel[0].id}`} className="rounded-lg bg-amber-50/70 p-3"><div className="flex justify-between text-xs"><span className="text-slate-600">Пробег</span><b>{myFuel[0].distanceKm} км</b></div><div className="mt-2 flex justify-between text-xs"><span className="text-slate-600">Топливо</span><b>{myFuel[0].fuelLiters} л</b></div><div className="mt-2 flex justify-between text-xs"><span className="text-slate-600">Расход к норме</span><b className={myFuel[0].varianceLiters > 0 ? 'text-amber-800' : 'text-emerald-800'}>{myFuel[0].varianceLiters > 0 ? '+' : ''}{myFuel[0].varianceLiters.toFixed(1)} л</b></div></div> : <div className="py-3 text-xs text-slate-500">Показания ещё не внесены.</div>}<button data-testid="button-shift-fuel" onClick={onShift} className="btn btn-quiet mt-3 w-full">Записать одометр и топливо</button></div></section>
    </div>
  </div>;
}

function MethodistPage({ cadets, readiness, search, onSearch, onPrint, onRecord, onAddCadet, onInstallment, onCreateInstructor, onTheoryPassed, isLoading }: { cadets: AutoSchool55Cadet[]; readiness: AutoSchool55ExamReadiness[]; search: string; onSearch: (s: string) => void; onPrint: () => void; onRecord: (id: string) => void; onAddCadet: () => void; onInstallment: () => void; onCreateInstructor: () => void; onTheoryPassed: (id: string) => void; isLoading: boolean }) {
  const [branch, setBranch] = useState('Все филиалы');
  const rows = readiness.filter(r => (branch === 'Все филиалы' || r.branchName === branch) && (!search || r.fullName.toLowerCase().includes(search.toLowerCase()) || r.contractNumber.toLowerCase().includes(search.toLowerCase())));
  const branches = ['Все филиалы', ...Array.from(new Set(readiness.map(r => r.branchName)))];
  const eligible = rows.filter(r => r.eligible);
  return <div><PageHeading kicker="Методист · учебная часть" title="Группы и готовность к ГИБДД" detail="Четыре условия допуска собраны в одной ведомости." action={<div className="flex flex-wrap gap-2"><button data-testid="button-print-roster" onClick={onPrint} className="btn btn-quiet"><Printer size={15}/>Печатать список</button><button data-testid="button-add-cadet" onClick={onAddCadet} className="btn btn-primary"><Users size={15}/>Новый курсант</button></div>}/>
    <div className="grid gap-3 sm:grid-cols-4"><Stat label="Курсантов" value={`${cadets.length}`} note="В учебном процессе" icon={Users} tone="navy" testId="value-cadet-count"/><Stat label="Допущены к экзамену" value={`${readiness.filter(r => r.eligible).length}`} note="Все четыре условия выполнены" icon={ShieldCheck} testId="value-ready-count"/><Stat label="Не хватает часов" value={`${readiness.filter(r => !r.hoursReady).length}`} note="До минимального объёма практики" icon={Clock3} tone="gold" testId="value-hours-pending"/><Stat label="Есть долг" value={`${cadets.filter(c => c.isBlockedByDebt).length}`} note="Требуется сверка оплат" icon={CreditCard} tone="red" testId="value-debt-blocked"/></div>
    <section className="panel mt-5 overflow-hidden"><div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:px-5"><div><div className="eyebrow">Актуальный реестр</div><h2 className="font-display mt-1 text-lg font-extrabold">Готовность курсантов</h2></div><div className="flex flex-wrap gap-2"><label className="relative"><Search size={14} className="absolute left-3 top-2.5 text-slate-400"/><input data-testid="input-cadet-filter" className="field w-[190px] py-2 pl-8 text-xs" placeholder="Имя или договор" value={search} onChange={e => onSearch(e.target.value)}/></label><select data-testid="select-branch-filter" className="field w-[150px] py-2 text-xs" value={branch} onChange={e => setBranch(e.target.value)}>{branches.map(b => <option key={b}>{b}</option>)}</select><button data-testid="button-create-instructor" className="btn btn-quiet !py-2 text-xs" onClick={onCreateInstructor}><CarFront size={14}/>Инструктор</button><button data-testid="button-create-installment" className="btn btn-quiet !py-2 text-xs" onClick={onInstallment}><CreditCard size={14}/>Этап оплаты</button></div></div>
      {isLoading ? <div className="p-5"><Skeleton rows={5}/></div> : rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-3">Курсант / группа</th><th className="px-4 py-3">Часы</th><th className="px-4 py-3">Медсправка</th><th className="px-4 py-3">Теория</th><th className="px-4 py-3">Оплата</th><th className="px-4 py-3">Допуск</th><th className="px-4 py-3 text-right">Документы</th></tr></thead><tbody className="divide-y divide-slate-100">{rows.map(r => <tr data-testid={`row-readiness-${r.cadetId}`} key={r.cadetId} className="hover:bg-slate-50/70"><td className="px-5 py-3"><div className="font-bold text-slate-800">{r.fullName}</div><div className="mt-1 text-[10px] text-slate-400">{r.contractNumber} · {r.groupNumber} · {r.branchName}</div></td><td className="px-4 py-3"><Condition ok={r.hoursReady} text={`${r.hoursCompleted}/${r.hoursRequired} ч`}/></td><td className="px-4 py-3"><Condition ok={r.medicalReady} text={r.medCertExpiresOn ? `до ${dateLabel(r.medCertExpiresOn)}` : 'нет данных'}/></td><td className="px-4 py-3"><div className="flex items-center gap-2"><Condition ok={r.theoryReady} text={r.theoryReady ? 'Сдана' : 'Не сдана'}/>{!r.theoryReady && <button data-testid={`button-mark-theory-${r.cadetId}`} onClick={() => onTheoryPassed(r.cadetId)} className="rounded-md border border-slate-200 px-2 py-1 text-[9px] font-bold text-slate-600 hover:bg-emerald-50">Отметить</button>}</div></td><td className="px-4 py-3"><Condition ok={r.paymentReady} text={r.paymentReady ? 'Оплачено' : money(Math.max(0, r.totalContractPrice - r.paidAmount))}/></td><td className="px-4 py-3"><span data-testid={`status-eligibility-${r.cadetId}`} className={`rounded-full px-2 py-1 text-[10px] font-bold ${r.eligible ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}>{r.eligible ? 'Допущен' : 'Не готов'}</span></td><td className="px-4 py-3 text-right"><button data-testid={`button-print-record-${r.cadetId}`} onClick={() => onRecord(r.cadetId)} className="rounded-md border border-slate-200 p-2 text-slate-600 hover:bg-white" title="Печать driving-book"><BookOpen size={14}/></button></td></tr>)}</tbody></table></div> : <div className="p-5"><Empty title="Ведомость пуста" text="Измените фильтр или добавьте курсантов, чтобы увидеть готовность." /></div>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-[10px] text-slate-500"><span>В реестр допускаются только курсанты, прошедшие все 4 условия.</span><span data-testid="text-roster-eligible" className="font-bold text-emerald-800">Готовы к печати: {eligible.length}</span></div>
    </section>
    <div className="mt-5 grid gap-4 md:grid-cols-[1.1fr_.9fr]"><div className="panel p-5"><div className="eyebrow">Правило допуска</div><h3 className="font-display mt-1 text-lg font-extrabold">Все условия обязательны</h3><div className="mt-4 grid gap-2 sm:grid-cols-2">{['Необходимый объём часов', 'Действующая медсправка', 'Внутренняя теория сдана', 'Договор оплачен полностью'].map((t, i) => <div key={t} data-testid={`readiness-rule-${i}`} className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-xs font-semibold text-slate-600"><span className="mono text-emerald-700">0{i + 1}</span>{t}</div>)}</div></div><div className="panel-dark flex flex-col justify-between p-5"><div><div className="eyebrow text-emerald-300">Для печати</div><h3 className="font-display mt-2 text-xl font-extrabold">Ведомость в один клик</h3><p className="mt-2 text-xs leading-5 text-slate-300">Печатный список содержит только курсантов, у которых выполнены четыре условия готовности.</p></div><button data-testid="button-print-eligible-roster" onClick={onPrint} className="btn btn-primary mt-5 w-full"><Printer size={15}/>Печать допущенных · {eligible.length}</button></div></div>
  </div>;
}
function Condition({ ok, text }: { ok: boolean; text: string }) { return <span className={`inline-flex items-center gap-1.5 ${ok ? 'text-emerald-800' : 'text-amber-800'}`}><span className={`flex h-4 w-4 items-center justify-center rounded-full ${ok ? 'bg-emerald-100' : 'bg-amber-100'}`}>{ok ? <Check size={10}/> : <X size={10}/>}</span>{text}</span>; }

function DirectorPage({ dashboard, payroll, readiness, fuelLogs, installments, onReview, onNewInstallment, isLoading }: { dashboard?: { cadetsCount: number; activeLessonsToday: number; overdueDebtRub: number; collectedMonthRub: number; examReadyCount: number }; payroll: AutoSchool55PayrollRow[]; readiness: AutoSchool55ExamReadiness[]; fuelLogs: AutoSchool55FuelLog[]; installments: AutoSchool55Installment[]; onReview: (p: AutoSchool55Installment, decision: 'confirmed'|'rejected') => void; onNewInstallment: () => void; isLoading: boolean }) {
  const fuelByInstructor = new Map(fuelLogs.map(f => [f.instructorId, f]));
  const payrollTotal = payroll.reduce((n, r) => n + r.amountRub, 0);
  const pending = installments.filter(p => p.status === 'pending' || p.status === 'reported' || p.status === 'overdue');
  if (isLoading) return <><PageHeading kicker="Директор · обзор" title="Показатели школы" detail="Сводка по обучению, оплатам и работе автопарка."/><Skeleton rows={5}/></>;
  return <div><PageHeading kicker="Директор · обзор" title="Управление без лишнего шума" detail="Операционная сводка по школе на текущий период." action={<button data-testid="button-director-add-installment" onClick={onNewInstallment} className="btn btn-primary"><CreditCard size={15}/>Добавить этап оплаты</button>}/>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Stat label="Собрано за месяц" value={money(dashboard?.collectedMonthRub)} note="По подтверждённым оплатам" icon={WalletCards} testId="value-month-revenue"/><Stat label="Задолженность" value={money(dashboard?.overdueDebtRub)} note="Требует внимания" icon={ArrowDownRight} tone="red" testId="value-overdue-debt"/><Stat label="Курсантов в обучении" value={`${dashboard?.cadetsCount ?? 0}`} note={`${dashboard?.activeLessonsToday ?? 0} занятий сегодня`} icon={GraduationCap} tone="navy" testId="value-active-cadets"/><Stat label="Готовы к экзамену" value={`${dashboard?.examReadyCount ?? readiness.filter(r => r.eligible).length}`} note="Выполнены все критерии" icon={ShieldCheck} testId="value-director-ready"/></div>
    <div className="mt-5 grid gap-5 xl:grid-cols-[1.1fr_.9fr]">
      <section className="panel overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 p-5"><div><div className="eyebrow">Расчёт за период</div><h2 className="font-display mt-1 text-lg font-extrabold">Начисления инструкторов</h2></div><div className="rounded-lg bg-slate-100 p-2 text-slate-600"><WalletCards size={17}/></div></div>{payroll.length ? <div className="overflow-x-auto"><table className="w-full min-w-[500px] text-left text-xs"><thead className="bg-slate-50 text-[10px] uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Инструктор</th><th className="px-3 py-3">Занятия</th><th className="px-3 py-3">Часы</th><th className="px-5 py-3 text-right">Начислено</th></tr></thead><tbody className="divide-y divide-slate-100">{payroll.map(r => <tr data-testid={`row-payroll-${r.instructorId}`} key={r.instructorId}><td className="px-5 py-3 font-bold text-slate-700">{r.instructorName}<div className="mt-1 text-[10px] font-normal text-slate-400">{money(r.ratePerAcademicHour)} / ак. ч</div></td><td className="px-3 py-3 text-slate-600">{r.completedLessons}</td><td className="px-3 py-3 text-slate-600">{r.academicHours}</td><td data-testid={`value-payroll-${r.instructorId}`} className="px-5 py-3 text-right font-bold">{money(r.amountRub)}</td></tr>)}</tbody></table><div className="flex justify-between bg-slate-50 px-5 py-3 text-xs"><span className="font-semibold text-slate-600">Итого к начислению</span><b data-testid="value-payroll-total">{money(payrollTotal)}</b></div></div> : <div className="p-5"><Empty title="Нет начислений" text="Данные появятся после закрытия занятий инструкторами."/></div>}</section>
      <section className="panel p-5"><div className="flex items-start justify-between"><div><div className="eyebrow">Эффективность автопарка</div><h2 className="font-display mt-1 text-lg font-extrabold">Расход топлива</h2></div><Fuel size={18} className="text-amber-600"/></div><div className="mt-4 space-y-3">{fuelLogs.length ? fuelLogs.map(f => { const instructor = payroll.find(p => p.instructorId === f.instructorId); const label = instructor?.instructorName ?? 'Инструктор'; return <div key={f.id} data-testid={`row-fuel-efficiency-${f.id}`} className="rounded-xl bg-slate-50 p-3"><div className="flex justify-between gap-2"><div className="text-xs font-bold text-slate-700">{label}</div><div className="mono text-[10px] text-slate-500">{f.distanceKm} км</div></div><div className="mt-3 flex items-center gap-3"><div className="bar-track flex-1"><div className="bar-fill" style={{ width: `${Math.min(100, Math.max(5, (f.fuelLiters / Math.max(f.expectedFuelLiters, 1)) * 50))}%` }}/></div><div className="w-24 text-right text-[10px] font-semibold text-slate-600">{f.fuelLiters.toFixed(1)} л <span className={f.varianceLiters > 0 ? 'text-amber-700' : 'text-emerald-700'}>({f.varianceLiters > 0 ? '+' : ''}{f.varianceLiters.toFixed(1)})</span></div></div></div>; }) : <Empty title="Пока нет данных" text="Расход появится после регистрации смены и пробега."/>}</div><div className="mt-4 flex items-center gap-2 border-t pt-3 text-[10px] text-slate-400"><Gauge size={13}/>Сравнение с нормой автомобиля, данные не являются топливной интеграцией.</div></section>
    </div>
    <section className="panel mt-5 overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 p-5"><div><div className="eyebrow">Операции по оплатам</div><h2 className="font-display mt-1 text-lg font-extrabold">Платежи на проверке</h2></div><span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-bold text-amber-800">{pending.length} требуют решения</span></div>{pending.length ? <div className="divide-y divide-slate-100">{pending.map(p => <div key={p.id} data-testid={`row-director-payment-${p.id}`} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><div className="text-sm font-bold text-slate-800">{p.cadetName}</div><div className="mt-1 text-[11px] text-slate-500">{p.purpose} · срок {dateLabel(p.dueDate)}</div></div><div className="mono text-sm font-semibold">{money(p.amountRub)}</div><span className={`w-fit rounded-full px-2 py-1 text-[9px] font-bold ${p.status === 'overdue' ? 'bg-rose-100 text-rose-700' : p.status === 'reported' ? 'bg-sky-100 text-sky-700' : 'bg-amber-100 text-amber-800'}`}>{p.status === 'overdue' ? 'Просрочка' : p.status === 'reported' ? 'Курсант сообщил об оплате' : 'Ожидает сверки'}</span><div className="flex gap-2"><button data-testid={`button-confirm-payment-${p.id}`} onClick={() => onReview(p, 'confirmed')} className="btn btn-primary !px-3 !py-2 text-[11px]"><Check size={13}/>Подтвердить</button><button data-testid={`button-reject-payment-${p.id}`} onClick={() => onReview(p, 'rejected')} className="btn btn-quiet !px-3 !py-2 text-[11px]">Отклонить</button></div></div>)}</div> : <div className="p-5"><Empty title="Нет ожидающих платежей" text="Новые записи появятся после внесения этапов оплаты."/></div>}<p className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-[10px] text-slate-500">Подтверждайте оплату только после фактической сверки поступления. Интерфейс не проводит платежи.</p></section>
  </div>;
}

function Router() {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}><Switch><Route path="/" component={AppFrame}/><Route path="/instructor" component={AppFrame}/><Route path="/methodist" component={AppFrame}/><Route path="/director" component={AppFrame}/><Route component={NotFound}/></Switch></ErrorBoundary>;
}
const queryClient = new QueryClient();
function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router/></WouterRouter><Toaster/></TooltipProvider></QueryClientProvider>;
}
export default App;
