"""Public JSON types shared by the workspace endpoints and the home screen."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field

IsoDateTime = Annotated[str, Field(json_schema_extra={"format": "date-time"})]
TaskStatus = Literal["planned", "blocked", "ready", "in_progress", "review", "done"]


class Health(BaseModel):
    status: Literal["ok"]
    identityMode: Literal["demo"]


class Person(BaseModel):
    id: str
    name: str


class Profile(Person):
    profileLabel: str


class DemoUser(Profile):
    skillLevel: str
    identityMode: Literal["demo"]


class Member(Profile):
    role: str


class ProjectInfo(BaseModel):
    id: str
    name: str
    description: str
    stage: Literal["product_idea", "research_plan", "user_research", "smarter", "canvas",
                   "user_story_map", "backlog", "sprint", "daily_demo_retro"]
    createdAt: IsoDateTime


class Milestone(BaseModel):
    title: str
    state: Literal["done", "current", "pending"]


class SprintInfo(BaseModel):
    id: str
    number: int
    title: str
    status: str
    startsAt: IsoDateTime
    endsAt: IsoDateTime
    milestones: list[Milestone]


class Source(BaseModel):
    id: str
    title: str
    url: str


class DocumentInfo(BaseModel):
    id: str
    projectId: str
    title: str
    content: str
    contentType: str
    sourceUrl: str | None
    createdAt: IsoDateTime
    updatedAt: IsoDateTime


class DecisionInfo(BaseModel):
    id: str
    title: str
    description: str
    reason: str | None
    status: Literal["draft", "proposed", "confirmed", "rejected"]
    author: Person
    createdAt: IsoDateTime
    confirmedAt: IsoDateTime | None
    document: Source | None
    relatedTaskIds: list[str]


class TaskInfo(BaseModel):
    id: str
    projectId: str
    sprintId: str | None
    title: str
    description: str
    assignee: Person | None
    status: TaskStatus
    statusLabel: str
    priority: str
    deadline: IsoDateTime | None
    dependsOn: list[str]
    unblockedBy: str | None
    availableBecause: str | None
    nextStep: str
    acceptanceCriteria: list[str]
    result: str | None
    createdAt: IsoDateTime
    updatedAt: IsoDateTime


class Preferences(BaseModel):
    hintFrequency: str


class Briefing(BaseModel):
    status: Literal["ready", "empty", "needsClarification"]
    unreadEventCount: int
    summary: str | None
    responsible: Person | None = None


class Change(BaseModel):
    id: str
    type: Literal["decisionConfirmed", "taskStatusChanged", "proposalApplied", "projectUpdated"]
    title: str
    decisionId: str | None = None
    createdAt: IsoDateTime


class GraphNode(BaseModel):
    id: str
    type: Literal["change", "task", "decision"]
    label: str
    summary: str


class GraphEdge(BaseModel):
    source: str = Field(alias="from")
    to: str


class Graph(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]


class Recap(BaseModel):
    user: Member
    project: ProjectInfo
    briefing: Briefing
    changes: list[Change]
    throughEventId: int
    decision: DecisionInfo | None
    nextTask: TaskInfo | None
    sprint: SprintInfo | None
    graph: Graph
    notifications: list[dict]
