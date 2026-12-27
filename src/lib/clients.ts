import { dealProjectIds } from "./deals";
import { paymentTotals } from "./projects";
import type { Client, Deal, Project } from "./types";

export interface ClientMoney {
  /** Tổng giá trị hợp đồng đã ký */
  signed: number;
  paid: number;
  owed: number;
}

/** Tiền đã thu của một hợp đồng lấy từ các đợt thanh toán của dự án gắn với nó */
export function dealPaid(deal: Deal, projects: Project[]): number {
  const ids = new Set(dealProjectIds(deal));
  return projects.filter((p) => ids.has(p.id)).reduce((n, p) => n + paymentTotals(p.payments).paid, 0);
}

export function clientMoney(client: Client, deals: Deal[], projects: Project[]): ClientMoney {
  const mine = deals.filter((d) => d.clientId === client.id && d.stage === "signed");
  const signed = mine.reduce((n, d) => n + (d.value ?? 0), 0);
  const paid = mine.reduce((n, d) => n + dealPaid(d, projects), 0);
  return { signed, paid, owed: Math.max(0, signed - paid) };
}

/** Dự án của khách: gắn qua hợp đồng, hoặc trùng tên khách hàng ghi trong dự án */
export function clientProjects(client: Client, deals: Deal[], projects: Project[]): Project[] {
  const ids = new Set(deals.filter((d) => d.clientId === client.id).flatMap(dealProjectIds));
  const name = client.name.trim().toLowerCase();
  return projects.filter((p) => ids.has(p.id) || p.client.trim().toLowerCase() === name);
}
