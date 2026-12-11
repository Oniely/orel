import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TableInfo } from "../../../types/database";
import { Sidebar } from "./Sidebar";

const context = { connectionId: "conn", activeDatabase: "app", activeTableName: "orders", databaseKey: "conn::app" };
const tables: TableInfo[] = [
  { name: "orders", tableType: "table", rowEstimate: null },
  { name: "users", tableType: "table", rowEstimate: null },
  { name: "active_users", tableType: "view", rowEstimate: null },
];

vi.mock("../../../hooks/dashboard/useDashboardContext", () => ({ useDashboardContext: () => context }));
vi.mock("../../../hooks/dashboard/useDashboardCommands", () => ({ useDashboardCommands: () => ({}) }));
vi.mock("../../../hooks/useTables", () => ({
  useListTables: () => ({ data: tables, isLoading: false, error: null }),
  useDropTables: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false }),
}));
vi.mock("../../../stores/dashboard.store", () => ({
  useDashboardStore: (select: (state: { sidebarOpen: boolean }) => unknown) => select({ sidebarOpen: true }),
  useDashboardStoreApi: () => ({}),
}));

const scrollIntoView = vi.fn();

beforeEach(() => {
  Element.prototype.scrollIntoView = scrollIntoView;
  scrollIntoView.mockClear();
});

afterEach(cleanup);

describe("Sidebar active table", () => {
  it("scrolls the open table into view and follows tab switches", () => {
    const { rerender } = render(<Sidebar />);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect((scrollIntoView.mock.contexts[0] as HTMLElement).dataset.sidebarItem).toBe("orders");

    context.activeTableName = "active_users";
    rerender(<Sidebar />);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    expect((scrollIntoView.mock.contexts[1] as HTMLElement).dataset.sidebarItem).toBe("active_users");
  });
});
