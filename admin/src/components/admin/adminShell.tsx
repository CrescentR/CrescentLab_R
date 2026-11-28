"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  FileText,
  Flame,
  Tags,
  Gauge,
  HardDrive,
  Home,
  Image,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Palette,
  PenLine,
  Settings,
  Sun,
  Users,
  X,
} from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import { motion } from "motion/react";
import { Button, ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { useSiteBranding } from "@/components/admin/siteBrandingProvider";
import { backgroundImageStyle } from "@/lib/site-settings";
import { getCurrentUser, isAuthenticated, logout, type AuthUser } from "@/lib/api/client";
import { useUiStore } from "@/store/uiStore";
import { buttonPress, fadeUp, stagger, transitionFast } from "@/components/home/motionConfig";

const publicSiteUrl = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? "http://localhost:3000";

const navGroups = [
  { label: "", items: [{ href: "/admin", label: "仪表盘", icon: Gauge, exact: true }] },
  {
    label: "内容",
    items: [
      { href: "/admin/postManagement", label: "文章", icon: FileText },
      { href: "/admin/notes", label: "札记", icon: PenLine },
      { href: "/admin/collections", label: "合集", icon: BookOpen },
      { href: "/admin/tags", label: "标签", icon: Tags },
    ],
  },
  { label: "", items: [{ href: "/admin/projects", label: "项目", icon: Flame }] },
  {
    label: "媒体",
    items: [
      { href: "/admin/media", label: "媒体库", icon: Image },
      { href: "/admin/comments", label: "评论", icon: MessageSquare },
    ],
  },
  {
    label: "系统",
    items: [
      { href: "/admin/storage", label: "存储", icon: HardDrive },
      { href: "/admin/settings", label: "设置", icon: Settings },
      { href: "/admin/users", label: "用户", icon: Users, prototype: true },
      { href: "/admin/plugins", label: "插件", icon: BookOpen, prototype: true },
      { href: "/admin/themes", label: "主题", icon: Palette, prototype: true },
    ],
  },
] as const;

const createLinks = [
  { href: "/admin/postManagement/new", label: "文章" },
  { href: "/admin/notes/new", label: "札记" },
  { href: "/admin/projects/new", label: "项目" },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }
    void getCurrentUser()
      .then((currentUser) => {
        if (!currentUser.is_admin) {
          router.replace("/login?error=forbidden");
          return;
        }
        setUser(currentUser);
      })
      .catch(() => router.replace("/login"))
      .finally(() => setAuthChecked(true));
  }, [router]);

  async function handleLogout() {
    await logout();
    router.replace("/login");
  }

  if (!authChecked || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] text-[var(--muted)]">
        正在验证身份…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--text)]">
      <div className="flex min-h-screen">
        <aside className="admin-sidebar hidden w-72 shrink-0 border-r border-[var(--border-soft)] bg-[var(--surface-glass)] lg:flex lg:flex-col">
          <SidebarBrand />
          <AdminNav pathname={pathname} onNavigate={() => setNavOpen(false)} />
          <SidebarAccount user={user} />
        </aside>

        {navOpen && (
          <div className="fixed inset-0 z-30 lg:hidden">
            <button aria-label="关闭导航" className="absolute inset-0 bg-black/40" onClick={() => setNavOpen(false)} type="button" />
            <aside className="admin-sidebar relative flex h-full w-72 flex-col bg-[var(--surface)] shadow-xl">
              <div className="flex items-center justify-between px-5 pt-5">
                <strong className="text-sm text-[var(--text-strong)]">导航</strong>
                <button aria-label="关闭导航" className="grid size-9 place-items-center rounded-[var(--radius)] text-[var(--muted)]" onClick={() => setNavOpen(false)} type="button">
                  <X size={16} />
                </button>
              </div>
              <AdminNav pathname={pathname} onNavigate={() => setNavOpen(false)} />
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-3 border-b border-[var(--border-soft)] bg-[var(--surface-glass)] px-4 backdrop-blur-xl md:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button aria-label="打开导航" className="grid size-9 place-items-center rounded-[var(--radius)] border border-[var(--border-soft)] text-[var(--text-strong)] lg:hidden" onClick={() => setNavOpen(true)} type="button">
                <Menu size={16} />
              </button>
              <div className="min-w-0">
                <span className="block font-lab-mono text-xs uppercase text-[var(--muted-low)]">管理</span>
                <strong className="block truncate text-sm text-[var(--text-strong)]">CrescentLab 后台控制台</strong>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <ButtonLink className="hidden sm:inline-flex" href={publicSiteUrl} icon={<Home size={15} />} variant="secondary">
                返回前台
              </ButtonLink>
              <ThemeToggle />
              <motion.div {...buttonPress}>
                <Button aria-label="退出登录" className="w-10 px-0" icon={<LogOut size={16} />} onClick={handleLogout} variant="secondary">
                  <span className="sr-only">退出登录</span>
                </Button>
              </motion.div>
            </div>
          </header>
          <motion.main animate="visible" initial="hidden" key={pathname} variants={fadeUp}>
            {children}
          </motion.main>
        </div>
      </div>
    </div>
  );
}

function SidebarBrand() {
  const siteBranding = useSiteBranding();
  return (
    <div className="px-5 py-6">
      <Link className="flex items-center gap-3" href="/admin">
        <span
          aria-label="CrescentLab admin logo"
          className="block size-11 shrink-0 rounded-[var(--radius)] border border-[var(--border-soft)] bg-[length:20px_20px] bg-center bg-no-repeat"
          role="img"
          style={backgroundImageStyle(siteBranding.adminLogoUrl)}
        />
        <span className="min-w-0">
          <span className="block truncate font-lab-display text-xl font-bold leading-tight text-[var(--text-strong)]">CrescentLab</span>
          <span className="mt-0.5 block text-xs leading-snug text-[var(--muted)]">后台控制台</span>
        </span>
      </Link>
      <motion.div animate="visible" className="mt-6 flex gap-2" initial="hidden" variants={stagger}>
        <motion.div className="min-w-0 flex-1" variants={fadeUp}>
          <Link className="admin-sidebar-action admin-sidebar-action-secondary" href={publicSiteUrl}>
            <ArrowLeft className="shrink-0" size={14} strokeWidth={2} />
            <span>返回前台</span>
          </Link>
        </motion.div>
        <motion.div className="relative min-w-0 flex-1" variants={fadeUp}>
          <details className="group">
            <summary className="admin-sidebar-action admin-sidebar-action-primary cursor-pointer list-none">
              <PenLine className="shrink-0" size={14} strokeWidth={2} />
              <span>新建</span>
            </summary>
            <div className="absolute left-0 right-0 z-10 mt-2 overflow-hidden rounded-[var(--radius)] border border-[var(--border-soft)] bg-[var(--surface)] shadow-lg">
              {createLinks.map((item) => (
                <Link className="block px-3 py-2 text-sm text-[var(--text-strong)] hover:bg-[var(--surface-field)]" href={item.href} key={item.href}>
                  {item.label}
                </Link>
              ))}
            </div>
          </details>
        </motion.div>
      </motion.div>
    </div>
  );
}

function AdminNav({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <nav className="admin-sidebar-nav flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-2">
      {navGroups.map((group) => (
        <div key={group.label || group.items[0].href}>
          {group.label && <p className="px-4 pb-1 pt-4 font-lab-mono text-[10px] uppercase tracking-wide text-[var(--muted-low)]">{group.label}</p>}
          <div className="flex flex-col gap-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = "exact" in item && item.exact ? pathname === item.href : pathname.startsWith(item.href);
              return (
                <Link className={cn("admin-sidebar-link", active && "is-active")} href={item.href} key={item.href} onClick={onNavigate}>
                  {active && <motion.span className="absolute inset-0 rounded-[var(--radius)] border border-[var(--cyan)] bg-[var(--cyan-soft)]" layoutId="admin-nav-active" transition={transitionFast} />}
                  <Icon className="relative z-10 shrink-0" size={17} strokeWidth={2} />
                  <span className="relative z-10 min-w-0 flex-1 truncate">{item.label}</span>
                  {"prototype" in item && item.prototype && <span className="relative z-10 text-[10px] text-[var(--muted-low)]">原型</span>}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function SidebarAccount({ user }: { user: AuthUser }) {
  const siteBranding = useSiteBranding();
  return (
    <div className="border-t border-[var(--border-soft)] p-4">
      <Panel className="p-4 shadow-none">
        <div className="flex items-center justify-between gap-3">
          <div>
            <span className="font-lab-mono text-xs uppercase text-[var(--muted-low)]">当前登录为</span>
            <strong className="mt-1 block text-sm text-[var(--text-strong)]">{user.nickname || user.username}</strong>
          </div>
          <span
            aria-label={`${user.username} avatar`}
            className="block size-9 rounded-[var(--radius)] bg-[var(--surface-field)] bg-cover bg-center"
            role="img"
            style={backgroundImageStyle(siteBranding.defaultAvatarUrl)}
          />
        </div>
      </Panel>
    </div>
  );
}

function ThemeToggle() {
  const theme = useUiStore((state) => state.theme);
  const toggleTheme = useUiStore((state) => state.toggleTheme);
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <motion.div {...buttonPress}>
      <Button aria-label="切换黑白主题" className="w-10 px-0" icon={<Icon size={16} />} onClick={toggleTheme} variant="secondary">
        <span className="sr-only">切换主题</span>
      </Button>
    </motion.div>
  );
}
