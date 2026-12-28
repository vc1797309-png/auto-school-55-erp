import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const autoSchool55InstructorsTable = pgTable(
  "auto_school_55_instructors",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fullName: text("full_name").notNull(),
    carModel: text("car_model").notNull(),
    carPlate: text("car_plate").notNull(),
    transmission: text("transmission").notNull(),
    ratePerAcademicHour: integer("rate_per_academic_hour").notNull().default(350),
    fuelNormLPer100Km: doublePrecision("fuel_norm_l_per_100_km").notNull().default(9.5),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("auto_school_55_instructors_plate_uq").on(table.carPlate),
    check(
      "auto_school_55_instructors_transmission_valid",
      sql`${table.transmission} IN ('MT', 'AT')`,
    ),
    check(
      "auto_school_55_instructors_rate_positive",
      sql`${table.ratePerAcademicHour} >= 0 AND ${table.fuelNormLPer100Km} > 0`,
    ),
  ],
);

export const autoSchool55CadetsTable = pgTable(
  "auto_school_55_cadets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    contractNumber: text("contract_number").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    branchName: text("branch_name").notNull(),
    groupNumber: text("group_number").notNull(),
    instructorId: uuid("instructor_id").references(
      () => autoSchool55InstructorsTable.id,
      { onDelete: "set null" },
    ),
    transmission: text("transmission").notNull().default("MT"),
    totalHoursRequired: integer("total_hours_required").notNull().default(56),
    hoursCompleted: integer("hours_completed").notNull().default(0),
    medCertExpiresOn: date("med_cert_expires_on", { mode: "string" }),
    internalTheoryPassed: boolean("internal_theory_passed").notNull().default(false),
    totalContractPrice: integer("total_contract_price").notNull(),
    paidAmount: integer("paid_amount").notNull().default(0),
    nextPaymentDue: date("next_payment_due", { mode: "string" }),
    isBlockedByDebt: boolean("is_blocked_by_debt").notNull().default(false),
    examSubmittedAt: timestamp("exam_submitted_at", { withTimezone: true }),
    telegramChatId: text("telegram_chat_id"),
    qrSecret: text("qr_secret").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("auto_school_55_cadets_contract_uq").on(table.contractNumber),
    uniqueIndex("auto_school_55_cadets_phone_uq").on(table.phone),
    uniqueIndex("auto_school_55_cadets_telegram_uq").on(table.telegramChatId),
    index("auto_school_55_cadets_group_idx").on(table.branchName, table.groupNumber),
    index("auto_school_55_cadets_instructor_idx").on(table.instructorId),
    check(
      "auto_school_55_cadets_hours_valid",
      sql`${table.totalHoursRequired} > 0 AND ${table.hoursCompleted} >= 0 AND ${table.hoursCompleted} <= ${table.totalHoursRequired}`,
    ),
    check(
      "auto_school_55_cadets_amounts_valid",
      sql`${table.totalContractPrice} >= 0 AND ${table.paidAmount} >= 0`,
    ),
    check(
      "auto_school_55_cadets_transmission_valid",
      sql`${table.transmission} IN ('MT', 'AT')`,
    ),
  ],
);

export const autoSchool55DrivingSlotsTable = pgTable(
  "auto_school_55_driving_slots",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    instructorId: uuid("instructor_id")
      .notNull()
      .references(() => autoSchool55InstructorsTable.id, { onDelete: "restrict" }),
    cadetId: uuid("cadet_id").references(() => autoSchool55CadetsTable.id, {
      onDelete: "set null",
    }),
    slotStart: timestamp("slot_start", { withTimezone: true }).notNull(),
    academicHours: integer("academic_hours").notNull().default(2),
    meetingPoint: text("meeting_point").notNull(),
    lessonTopic: text("lesson_topic"),
    status: text("status").notNull().default("available"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("auto_school_55_driving_slots_instructor_start_uq").on(
      table.instructorId,
      table.slotStart,
    ),
    index("auto_school_55_driving_slots_start_status_idx").on(
      table.slotStart,
      table.status,
    ),
    index("auto_school_55_driving_slots_cadet_idx").on(table.cadetId, table.slotStart),
    check(
      "auto_school_55_driving_slots_status_valid",
      sql`${table.status} IN ('available', 'booked', 'completed', 'no_show')`,
    ),
    check("auto_school_55_driving_slots_hours_positive", sql`${table.academicHours} > 0`),
  ],
);

export const autoSchool55InstallmentsTable = pgTable(
  "auto_school_55_installments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cadetId: uuid("cadet_id")
      .notNull()
      .references(() => autoSchool55CadetsTable.id, { onDelete: "cascade" }),
    amountRub: integer("amount_rub").notNull(),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    purpose: text("purpose").notNull(),
    status: text("status").notNull().default("pending"),
    reminderSentAt: timestamp("reminder_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("auto_school_55_installments_cadet_due_idx").on(table.cadetId, table.dueDate),
    index("auto_school_55_installments_status_due_idx").on(table.status, table.dueDate),
    check("auto_school_55_installments_amount_positive", sql`${table.amountRub} > 0`),
    check(
      "auto_school_55_installments_status_valid_v2",
      sql`${table.status} IN ('pending', 'reported', 'confirmed', 'overdue', 'rejected')`,
    ),
  ],
);

export const autoSchool55FuelLogsTable = pgTable(
  "auto_school_55_fuel_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    instructorId: uuid("instructor_id")
      .notNull()
      .references(() => autoSchool55InstructorsTable.id, { onDelete: "restrict" }),
    shiftDate: date("shift_date", { mode: "string" }).notNull(),
    odometerStart: integer("odometer_start").notNull(),
    odometerEnd: integer("odometer_end").notNull(),
    fuelLiters: doublePrecision("fuel_liters").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("auto_school_55_fuel_logs_instructor_date_idx").on(
      table.instructorId,
      table.shiftDate,
    ),
    check(
      "auto_school_55_fuel_logs_values_valid",
      sql`${table.odometerStart} >= 0 AND ${table.odometerEnd} >= ${table.odometerStart} AND ${table.fuelLiters} >= 0`,
    ),
  ],
);

export const autoSchool55LoginAttemptsTable = pgTable(
  "auto_school_55_login_attempts",
  {
    ipHash: text("ip_hash").primaryKey(),
    windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull(),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
  },
  (table) => [
    check("auto_school_55_login_attempts_nonnegative", sql`${table.attempts} >= 0`),
  ],
);

export const insertAutoSchool55InstructorSchema = createInsertSchema(
  autoSchool55InstructorsTable,
).omit({ id: true, createdAt: true });
export const insertAutoSchool55CadetSchema = createInsertSchema(
  autoSchool55CadetsTable,
).omit({ id: true, qrSecret: true, createdAt: true, hoursCompleted: true, isBlockedByDebt: true });
export const insertAutoSchool55DrivingSlotSchema = createInsertSchema(
  autoSchool55DrivingSlotsTable,
).omit({ id: true, cadetId: true, status: true, completedAt: true, createdAt: true });
export const insertAutoSchool55InstallmentSchema = createInsertSchema(
  autoSchool55InstallmentsTable,
).omit({ id: true, paidAt: true, status: true, reminderSentAt: true, createdAt: true });
export const insertAutoSchool55FuelLogSchema = createInsertSchema(
  autoSchool55FuelLogsTable,
).omit({ id: true, createdAt: true });

export type InsertAutoSchool55Instructor = z.infer<
  typeof insertAutoSchool55InstructorSchema
>;
export type InsertAutoSchool55Cadet = z.infer<typeof insertAutoSchool55CadetSchema>;
export type InsertAutoSchool55DrivingSlot = z.infer<
  typeof insertAutoSchool55DrivingSlotSchema
>;
export type InsertAutoSchool55Installment = z.infer<
  typeof insertAutoSchool55InstallmentSchema
>;
export type InsertAutoSchool55FuelLog = z.infer<
  typeof insertAutoSchool55FuelLogSchema
>;

export type AutoSchool55Instructor =
  typeof autoSchool55InstructorsTable.$inferSelect;
export type AutoSchool55Cadet = typeof autoSchool55CadetsTable.$inferSelect;
export type AutoSchool55DrivingSlot = typeof autoSchool55DrivingSlotsTable.$inferSelect;
export type AutoSchool55Installment = typeof autoSchool55InstallmentsTable.$inferSelect;
export type AutoSchool55FuelLog = typeof autoSchool55FuelLogsTable.$inferSelect;
