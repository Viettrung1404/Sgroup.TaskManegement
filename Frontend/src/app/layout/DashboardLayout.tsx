import { AppSidebar } from "@/widgets/app-sidebar/ui"
import { Separator } from "@/shared/ui/separator"
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/shared/ui/sidebar"
import { Outlet } from "react-router-dom"
import { useEffect } from "react"
import { useWorkspaceStore } from "@/entities/workspace/model"

export function DashboardLayout() {
  const { title, refreshWorkspaces } = useWorkspaceStore()
  
  useEffect(() => {
    refreshWorkspaces();
  }, [refreshWorkspaces]);

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12 border-b">
          <div className="flex items-center gap-2 px-4">
            <SidebarTrigger className="-ml-1" />
            <Separator
              orientation="vertical"
              className="mr-2 data-[orientation=vertical]:h-4"
            />
            <h1 className="text-lg font-semibold">{title}</h1>
          </div>
        </header>
        
        {/* Content wrapper - Child routes render here */}
        <div className="flex flex-1 flex-col gap-6 p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
