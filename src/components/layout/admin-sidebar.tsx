"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  CalendarCheck,
  ShoppingCart,
  Users,
  UserCheck,
  Sparkles,
  LogOut,
  ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/auth-store";

const menuItems = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/citas", label: "Citas Agendadas", icon: CalendarCheck },
  { href: "/admin/pedidos", label: "Pedidos y Pagos", icon: ShoppingCart },
  { href: "/admin/servicios", label: "Servicios y Tarifas", icon: Sparkles },
  { href: "/admin/productos", label: "Productos / Catálogo", icon: Package },
  { href: "/admin/empleados", label: "Personal y Equipo", icon: UserCheck },
];

export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const esAdmin = user?.rol === "admin";

  const visibleMenuItems = esAdmin
    ? menuItems
    : [{ href: "/admin/citas", label: "Mis Citas Agendadas", icon: CalendarCheck }];

  function handleLogout() {
    logout();
    router.push("/admin/login");
  }

  return (
    <aside className="hidden w-64 shrink-0 border-r border-[#E8DCD1] dark:border-[#2E221C] bg-[#FDFBF7] dark:bg-[#18120F] md:flex md:flex-col shadow-[2px_0_12px_rgba(44,24,16,0.03)] transition-colors">
      {/* Logotipo Xiorizos Vertical - Cabecera Limpia */}
      <div className="flex flex-col items-center justify-center border-b border-[#E8DCD1] dark:border-[#2E221C] p-4 bg-white dark:bg-[#1F1713]">
        <Link href={esAdmin ? "/admin" : "/admin/citas"} className="flex flex-col items-center group">
          <div className="relative w-36 h-20 transition-transform group-hover:scale-105">
            <Image
              src="/images/Logo_completo_vertical.webp"
              alt="Logo Xiorizos"
              fill
              sizes="144px"
              className="object-contain dark:brightness-0 dark:invert"
              priority
            />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-secondary dark:text-[#DDBFA7] mt-1.5 px-3 py-0.5 rounded-full bg-[#FAF6F2] dark:bg-[#2A1F1A] border border-[#E8DCD1] dark:border-[#3D2B22]">
            {esAdmin ? "Panel de Control" : "Portal Especialista"}
          </span>
        </Link>
      </div>

      <nav className="flex-1 space-y-1.5 px-3 py-4">
        {visibleMenuItems.map((item) => {
          const isActive =
            item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                isActive
                  ? "bg-gradient-to-r from-[#6E3D21] via-[#855230] to-[#9A613A] text-white font-semibold shadow-md shadow-[#6E3D21]/25"
                  : "text-[#5C4536] dark:text-[#D6C8BC] hover:bg-[#F3EBE1] dark:hover:bg-[#261C17] hover:text-[#3B1F0E] dark:hover:text-white"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  isActive ? "text-[#FFDBC7]" : "text-[#855230]/75 dark:text-[#C79E7E] group-hover:text-[#855230] dark:group-hover:text-[#DDBFA7]"
                )}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-4 border-t border-[#E8DCD1] dark:border-[#2E221C] mt-4">
          <Link
            href="/"
            target="_blank"
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-[#7D5C46] dark:text-[#C79E7E] hover:text-[#3B1F0E] dark:hover:text-white hover:bg-[#F3EBE1] dark:hover:bg-[#261C17] transition-colors"
          >
            <ExternalLink className="h-4 w-4 text-[#855230] dark:text-[#C79E7E]" />
            <span>Ver tienda pública</span>
          </Link>
        </div>
      </nav>

      <div className="border-t border-[#E8DCD1] dark:border-[#2E221C] p-3 bg-[#FAF6F2] dark:bg-[#140F0D]">
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-[#7D5C46] dark:text-[#D6C8BC] transition-colors hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
  );
}
