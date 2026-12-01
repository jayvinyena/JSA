/** BUILD_MARKER: JSA_LOCAL_G3C_V1_5_0_20261105 | v1.3.10 rule catalog, not executable in G1 */
export const RULE_CATALOG = [
    { id: 'RULE-001', order: 10, name: '상위 상태 동기화', description: '유효 하위 모두 완료 시 상위 완료. 완료 상위에 미완료 하위가 있으면 재진행.', defaultEnabled: true },
    { id: 'RULE-006', order: 20, name: '완료 일감 일정 보정', description: '날짜 누락 완료 일감에 완료 전환일 기준으로 시작일·기한 보정.', defaultEnabled: true },
    { id: 'RULE-002', order: 30, name: '시작일 누락 입력', description: '하위 최소 시작일 또는 최초 진행 전환일로 시작일 보정.', defaultEnabled: true },
    { id: 'RULE-003', order: 40, name: '종료일 누락 입력', description: '하위 최대 종료일 또는 최근 완료 전환일로 기한 보정.', defaultEnabled: true },
    { id: 'RULE-005', order: 50, name: '상위 종료일 동기화', description: '상위 기한을 유효 하위 최대 종료일에 맞춰 강제 동기화.', defaultEnabled: false },
    { id: 'RULE-004', order: 60, name: 'Epic 컴포넌트 보강', description: '모든 후손 컴포넌트 합집합을 Epic에 추가(ADD_ONLY).', defaultEnabled: true }
];
