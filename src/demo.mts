/** BUILD_MARKER: JSA_LOCAL_G3C_V1_5_0_20261105 | offline non-Jira fixtures */
import { type IssuePreview } from './domain.mjs';
export const DEMO_ID='11111111-2222-4333-8444-555555555555';
export const DEMO_JIRA_URL='local://demo';
export const DEMO_ISSUES: (IssuePreview & {dateHistoryComplete?:boolean;lastDoneTransitionDate?:string;firstProgressTransitionDate?:string;latestDateEditors?:object})[] = [
  {dateHistoryComplete:true,firstProgressTransitionDate:'2026-10-01',key:'DEMO-101',summary:'시스템 기능 묶음',issueType:'Epic',status:'진행 중',parentKey:'',components:['System'],versions:['M4'],startDate:'2026-10-01',dueDate:'',updated:'2026-11-04',priority:'Medium',labels:[],assignee:'담당자 A'},
  {dateHistoryComplete:true,lastDoneTransitionDate:'2026-11-03',key:'DEMO-102',summary:'전투 UI 마무리',issueType:'Task',status:'완료',parentKey:'DEMO-101',components:['UI'],versions:['M4'],startDate:'',dueDate:'',updated:'2026-11-03',priority:'Medium',labels:[],assignee:'담당자 B'},
  {dateHistoryComplete:true,firstProgressTransitionDate:'2026-10-20',key:'DEMO-103',summary:'몬스터 애니메이션',issueType:'Task',status:'진행 중',parentKey:'DEMO-101',components:['Animation'],versions:['M4'],startDate:'2026-10-22',dueDate:'2026-11-01',updated:'2026-11-04',priority:'Low',labels:['review'],assignee:'담당자 C'},
  {dateHistoryComplete:true,lastDoneTransitionDate:'2026-11-02',key:'DEMO-104',summary:'아이콘 리소스 확정',issueType:'Task',status:'완료',parentKey:'DEMO-101',components:['UI'],versions:['M4'],startDate:'2026-10-15',dueDate:'',updated:'2026-11-02',priority:'High',labels:[],assignee:'담당자 B'},
  {dateHistoryComplete:true,key:'DEMO-105',summary:'서버 점검 작업',issueType:'Task',status:'할 일',parentKey:'',components:['Server'],versions:['M5'],startDate:'',dueDate:'',updated:'2026-11-05',priority:'Low',labels:[],assignee:'담당자 D'},
  {dateHistoryComplete:true,firstProgressTransitionDate:'2026-10-25',key:'DEMO-106',summary:'클라이언트 최적화',issueType:'Task',status:'진행 중',parentKey:'',components:['Client'],versions:['M5'],startDate:'2026-10-25',dueDate:'2026-11-30',updated:'2026-11-05',priority:'Medium',labels:['perf'],assignee:'담당자 A'},
  {dateHistoryComplete:true,key:'DEMO-107',summary:'보류된 디자인 검토',issueType:'Task',status:'Hold',parentKey:'',components:['UI'],versions:['M4'],startDate:'',dueDate:'',updated:'2026-11-02',priority:'Low',labels:[],assignee:'담당자 C'},
  {dateHistoryComplete:true,lastDoneTransitionDate:'2026-10-21',key:'DEMO-108',summary:'연출 테스트',issueType:'Sub-task',status:'완료',parentKey:'DEMO-103',components:['Animation'],versions:['M4'],startDate:'2026-10-01',dueDate:'2026-10-20',updated:'2026-10-21',priority:'Medium',labels:[],assignee:'담당자 C'}
];
