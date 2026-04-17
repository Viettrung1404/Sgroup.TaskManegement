import { useEffect, useState } from "react"
import { Button } from "@/shared/ui/button"
import { Plus, Kanban, Archive } from "lucide-react"
import { WorkspaceList } from "@/widgets/workspace-list"
import { useWorkspaceStore } from "@/entities/workspace/model"
import { CreateWorkspaceDialog } from "@/shared/components/modal/create-workspace"
import { ArchivedWorkspacesDialog } from "@/shared/components/modal/archived-workspaces"
import { ROUTES } from "@/shared/config"
import { useNavigate } from "react-router-dom"

export default function DashboardPage() {
  const { setTitle, workspaces, refreshWorkspaces } = useWorkspaceStore()
  const navigate = useNavigate()
  const [isCreatingWorkspace, setIsCreatingWorkspace] = useState(false)
  const [showArchivedWorkspaces, setShowArchivedWorkspaces] = useState(false)

  const props = workspaces.map(ws => ({
    id: ws.id,
    title: ws.title,
    description: ws.description,
    boardCount: ws.boards.length,
    membersCount: ws.members.length,
    members: ws.members,
    boards: ws.boards.map(board => ({
      id: board.id,
      title: board.title,
      description: board.description,
    })),
    icon: Kanban
  }))

  useEffect(() => {
    setTitle("Dashboard")
  }, [setTitle])

  const handleAddWorkspace = () => {
    setIsCreatingWorkspace(true)
  }

  // WorkspaceList will handle creating board natively since we don't supply onAddBoard

  const handleBoardClick = (boardId: string) => {
    navigate(ROUTES.BOARD.detail(boardId))
  }

  return (
    <>
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-muted-foreground mt-1">
            Manage your workspaces and boards
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="lg" variant="outline" onClick={() => setShowArchivedWorkspaces(true)}>
            <Archive className="h-4 w-4" />
          </Button>
          <Button size="lg" onClick={handleAddWorkspace}>
            <Plus className="mr-2 h-4 w-4" />
            New Workspace
          </Button>
        </div>
      </div>

      {/* Workspaces List */}
      <WorkspaceList
        workspaces={props}
        onBoardClick={handleBoardClick}
        onMembersUpdate={refreshWorkspaces}
      />

      <CreateWorkspaceDialog open={isCreatingWorkspace} onOpenChange={setIsCreatingWorkspace} onSuccess={refreshWorkspaces} />
      
      <ArchivedWorkspacesDialog 
        open={showArchivedWorkspaces} 
        onOpenChange={setShowArchivedWorkspaces}
        onSuccess={refreshWorkspaces}
      />
    </>
  )
}
