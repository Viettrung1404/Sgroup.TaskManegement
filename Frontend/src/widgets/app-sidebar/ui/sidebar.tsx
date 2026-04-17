"use client"

import {
  Kanban,
  LayoutDashboard
} from "lucide-react"

import { NavMain } from "./sidebar-main"
import { NavUser } from "./sidebar-user"
import { TeamSwitcher } from "./sidebar-switcher"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/shared/ui/sidebar"

import { useWorkspaceStore } from "@/entities/workspace/model"
import { useAuthStore } from "@/features/auth/model/useAuthStore"
import { useMemo } from "react"

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { workspaces } = useWorkspaceStore()
  const { user } = useAuthStore()

  const displayUser = {
    name: user?.name || "User",
    email: user?.email || "user@example.com",
    avatar: "/avatars/shadcn.jpg", // Replace with realistic prop eventually
  }

  // Create navMain with Navigation and Workspaces from hook
  const navMain = useMemo(() => [
    {
      title: "Navigation",
      url: "/dashboard",
      isActive: true,
      items: [
        {
          title: "Dashboard",
          url: "/dashboard",
          icon: LayoutDashboard,
        },
      ],
    },
    {
      title: "Workspaces",
      url: "/workspaces",
      items: workspaces.map((workspace) => ({
        title: workspace.title,
        url: `/workspaces/${workspace.id}`,
        icon: Kanban,
      })),
    }
  ], [workspaces])

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher 
        />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={displayUser} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
