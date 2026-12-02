# JSA Local — 개발 소스 및 Windows 배포본

Jira 프로젝트별 규칙·Dry Run을 관리하는 Windows 로컬 실행형 자동화 도구입니다.

## 현재 기준 (2026-12-02)

- **최신 Windows 배포 패키지:** RC1-HF5-H7 / 앱 **v1.5.92** — [배포 ZIP](releases/JSA_LOCAL_DESKTOP_RC1_HF5_H7_BUILD_SYNC_V1_5_92_20261202.zip).
- **main 브랜치 TypeScript 원본:** UX-R5-C / **v1.5.88** 기준. 최신 ZIP은 실행 파일·설치 스크립트를 포함하지만 같은 버전의 TypeScript 원본 전체는 포함하지 않습니다. 따라서 `main`의 `npm run build` 결과가 v1.5.92와 동일하다고 가정하면 안 됩니다.
- **안전 정책:** 실제 Jira 변경(Production Write) 차단, 조회와 Dry Run만 허용.
- **수락 상태:** ZIP 무결성 확인 완료; 실제 Windows 설치·Jira 연동·실업무 Dry Run 수락 대기.

상세 변경 내역: [최신 배포 안내](releases/README_KO.md) · [릴리스 상태](docs/RELEASE_STATUS.md) · [개발 이력](docs/DEVELOPMENT_HISTORY.md).

공개 저장소이므로 계정·토큰·실제 Jira 내역·SQLite 데이터·운영 로그를 커밋하지 마세요.
