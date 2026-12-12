import { type UserRole } from "@abinest/contracts";
import { createRouter, createWebHistory } from "vue-router";

import { emailVerificationRedirect } from "./email-verification-guard";
import { passwordExpiryRedirect } from "./password-expiry-guard";

import { useAuthStore } from "@/stores/auth.store";

declare module "vue-router" {
  interface RouteMeta {
    /** When true, unauthenticated visitors are redirected to login. Default for app shell. */
    requiresAuth?: boolean;
    /** When true, authenticated visitors are redirected away (login/register). */
    guestOnly?: boolean;
    /** Platform role required to enter the route. Checked after authentication. */
    requiresRole?: UserRole;
  }
}

export function isRoomRouteName(name: unknown): boolean {
  return name === "rooms" || name === "room-message";
}

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: "/auth",
      component: () => import("@/layouts/AuthLayout.vue"),
      meta: { guestOnly: true },
      children: [
        {
          path: "login",
          name: "login",
          component: () => import("@/views/auth/LoginView.vue"),
        },
        {
          path: "register",
          name: "register",
          component: () => import("@/views/auth/RegisterView.vue"),
        },
        {
          path: "forgot-password",
          name: "forgot-password",
          component: () => import("@/views/auth/ForgotPasswordView.vue"),
        },
        {
          path: "reset-password",
          name: "reset-password",
          component: () => import("@/views/auth/ResetPasswordView.vue"),
        },
        { path: "", redirect: { name: "login" } },
      ],
    },
    {
      path: "/verify-email",
      component: () => import("@/layouts/AuthLayout.vue"),
      meta: { requiresAuth: true },
      children: [
        {
          path: "",
          name: "verify-email",
          component: () => import("@/views/auth/EmailVerificationView.vue"),
        },
      ],
    },
    {
      path: "/password-expired",
      component: () => import("@/layouts/AuthLayout.vue"),
      meta: { requiresAuth: true },
      children: [
        {
          path: "",
          name: "password-expired",
          component: () => import("@/views/auth/PasswordExpiredView.vue"),
        },
      ],
    },
    {
      path: "/join/:token",
      component: () => import("@/layouts/JoinLayout.vue"),
      children: [
        {
          path: "",
          name: "project-join",
          component: () => import("@/views/projects/ProjectJoinView.vue"),
        },
      ],
    },
    {
      path: "/",
      component: () => import("@/layouts/AppLayout.vue"),
      meta: { requiresAuth: true },
      children: [
        {
          path: "",
          name: "dashboard",
          component: () => import("@/views/DashboardView.vue"),
        },
        {
          path: "profile",
          name: "profile",
          meta: { requiresAuth: true },
          component: () => import("@/views/profile/ProfileView.vue"),
        },
        {
          path: "preferences",
          name: "preferences",
          meta: { requiresAuth: true },
          component: () => import("@/views/preferences/PreferencesView.vue"),
        },
        {
          path: "users",
          name: "users",
          meta: { requiresRole: "ADMIN" },
          component: () => import("@/views/users/UsersListView.vue"),
        },
        {
          path: "plugins",
          name: "plugins",
          meta: { requiresRole: "ADMIN" },
          component: () => import("@/views/plugins/PluginsView.vue"),
        },
        {
          path: "plugins/:pluginId",
          name: "plugin-detail",
          meta: { requiresRole: "ADMIN" },
          component: () => import("@/views/plugins/PluginDetailView.vue"),
        },
        {
          path: "settings",
          name: "settings",
          meta: { requiresRole: "ADMIN" },
          component: () => import("@/views/settings/SystemSettingsView.vue"),
        },
        {
          path: "users/:id",
          name: "user-detail",
          meta: { requiresRole: "ADMIN" },
          component: () => import("@/views/users/UserDetailView.vue"),
        },
        {
          path: "projects",
          name: "projects",
          meta: { requiresAuth: true },
          component: () => import("@/views/projects/ProjectsListView.vue"),
        },
        {
          path: "projects/new",
          name: "project-create",
          meta: { requiresAuth: true },
          component: () => import("@/views/projects/ProjectCreateView.vue"),
        },
        {
          path: "time",
          name: "time",
          meta: { requiresAuth: true },
          component: () => import("@/views/projects/ProjectTimeView.vue"),
        },
        {
          path: "projects/:slug/time",
          redirect: (to) => ({
            name: "time",
            query: { project: String(to.params.slug) },
          }),
        },
        {
          path: "projects/:slug/members",
          name: "project-members",
          meta: { requiresAuth: true },
          component: () => import("@/views/projects/ProjectMembersView.vue"),
        },
        {
          path: "projects/:slug",
          name: "project-detail",
          meta: { requiresAuth: true },
          component: () => import("@/views/projects/ProjectDetailView.vue"),
        },
        {
          path: "calls/:callId",
          name: "call",
          meta: { requiresAuth: true },
          component: () => import("@/views/calls/CallView.vue"),
        },
        {
          path: "rooms/:roomId",
          name: "rooms",
          meta: { requiresAuth: true },
          component: () => import("@/views/rooms/RoomView.vue"),
        },
        {
          path: "rooms/:roomId/messages/:messageId",
          name: "room-message",
          meta: { requiresAuth: true },
          component: () => import("@/views/rooms/RoomView.vue"),
        },
      ],
    },
    { path: "/:pathMatch(.*)*", redirect: { name: "dashboard" } },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();

  if (!auth.sessionReady) {
    await auth.hydrateSession();
  }

  const needsAuth = to.matched.some((record) => record.meta.requiresAuth);
  const guestOnly = to.matched.some((record) => record.meta.guestOnly);

  if (needsAuth && !auth.isAuthenticated) {
    return { name: "login", query: { redirect: to.fullPath } };
  }

  if (auth.isAuthenticated) {
    const redirect =
      emailVerificationRedirect(auth.emailVerificationPending, to) ??
      (auth.emailVerificationPending ? null : passwordExpiryRedirect(auth.passwordExpired, to));
    if (redirect) {
      return redirect;
    }
  }

  if (guestOnly && auth.isAuthenticated) {
    return { name: "dashboard" };
  }

  const requiredRole = [...to.matched].reverse().find((record) => record.meta.requiresRole)
    ?.meta.requiresRole;
  if (requiredRole && auth.user?.role !== requiredRole) {
    return { name: "dashboard" };
  }

  return true;
});
