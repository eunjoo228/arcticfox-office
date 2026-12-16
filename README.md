# 아틱폭스 오피스 · ARCTIC FOX Lash Atelier

> **https://eunjoo228.github.io/arcticfox-office/**
>
> 가정동 루원시티 속눈썹 시술샵 **아틱폭스**의 매장 오피스.
> 설치 없이 브라우저에서 열고, 휴대폰에서 「홈 화면에 추가」하면 앱처럼 쓸 수 있습니다.

---

## 1. 화면 구성

| 탭 | 하는 일 |
| --- | --- |
| **오늘의 보드** | 날짜별 예약을 **정은주 · 회원권 · 반영구** 세 창으로 나눠 보여 줍니다. 예약 추가/수정, 상태 변경(예약 → 시술중 → 완료), 메모, 그날의 할 일과 메모, [일정 복사]로 문자·카톡에 붙여넣기 |
| **고객 · 리터치** | 마지막 시술일 기준 **21일** 리터치 기준을 자동 계산해 2~3주차 고객을 위로 올려 줍니다. [안내 완료] 체크, [리터치 연락]으로 오늘 할 일에 추가, 고객별 시술 이력·메모 |
| **규정 · 공지** | 예약금 15,000원 · 리터치 21일 50% · 지각 10분 등 규정과 문자 템플릿을 **한 번에 복사** |
| **연동 설정** | Firebase 연결, JSON 내보내기/가져오기, 예시 데이터 |

### 처음 3분
1. **연동 설정 → 예시 데이터 넣기** 로 화면 모양을 확인합니다. (실제 데이터가 아니며 [예시 데이터 지우기]로 지워집니다.)
2. **오늘의 보드 → + 예약 추가** 로 오늘 예약을 넣습니다.
3. 예약 상태를 **완료**로 바꾸면 그 고객과 시술 이력이 **고객 · 리터치**에 자동으로 쌓입니다.

---

## 2. 데이터는 어디에 저장되나

| 모드 | 저장 위치 | 특징 |
| --- | --- | --- |
| 기본 (설정 없음) | 브라우저 `localStorage` | 인터넷 없이 바로 동작. 기기마다 따로 저장 |
| **Firebase 연결** | Realtime Database 또는 Firestore | 휴대폰·PC가 **실시간**으로 같은 데이터를 봄 |

Firebase 설정을 저장하지 않으면 이 브라우저 안에서만 저장됩니다. 기기를 바꾸기 전에는 **연동 설정 → 파일로 내보내기**로 백업해 두세요.

---

## 3. Firebase 연결 (약 5분)

1. <https://console.firebase.google.com> → **프로젝트 만들기** (예: `arcticfox-office`)
2. 왼쪽 **빌드 → Realtime Database → 데이터베이스 만들기** → 위치 선택 → **잠금 모드**로 시작
3. 왼쪽 위 ⚙️ **프로젝트 설정 → 일반 → 내 앱(웹 `</>` 추가)** → `firebaseConfig` 값 복사
4. 오피스 → **연동 설정** → `firebaseConfig 붙여넣기` 칸에 그대로 붙여넣으면 값이 자동으로 채워집니다 → **저장하고 연결**
   - `databaseURL`이 있으면 **Realtime Database**, 없으면 **Firestore**로 연결합니다.
5. 처음 연결할 때 “이 브라우저에 있던 N건을 Firebase에도 올릴까요?”라고 물으면 **확인**을 누릅니다.

### 보안 규칙 — 권장: 본인만 접근

이 페이지는 GitHub Pages에 **공개**되어 있고, Firebase 주소를 아는 사람은 규칙에 따라 데이터를 읽을 수 있습니다. 고객 이름·연락처가 들어가므로 **아래처럼 로그인한 본인만** 읽고 쓸 수 있게 잠그는 것을 권합니다.

Realtime Database → **규칙**:

```json
{
  "rules": {
    "office": {
      ".read": "auth != null",
      ".write": "auth != null"
    }
  }
}
```

그다음:

1. Firebase 콘솔 → **빌드 → Authentication → 시작하기 → 이메일/비밀번호 사용 설정**
2. **사용자 → 사용자 추가** 로 본인 이메일·비밀번호를 하나 만듭니다.
3. 오피스 → **연동 설정 → Firebase 로그인**에 그 이메일·비밀번호로 로그인합니다. (비밀번호는 저장되지 않습니다.)
4. 로그인하지 않은 상태에서는 “Firebase 권한이 없습니다”라는 안내가 뜹니다. → 그때는 다시 로그인하면 됩니다.

> **테스트용 공개 규칙** (`".read": true, ".write": true`)은 편하지만, 주소를 아는 누구나 고객 정보를 읽고 지울 수 있습니다. 실제 고객 정보를 넣을 때는 쓰지 마세요.

### Firestore를 쓸 때

컬렉션 이름은 `office_reservations`, `office_customers`, `office_memos`, `office_tasks`, 설정 문서는 `office_settings/meta` 입니다. 규칙 예시:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /office_reservations/{doc} { allow read, write: if request.auth != null; }
    match /office_customers/{doc}    { allow read, write: if request.auth != null; }
    match /office_memos/{doc}        { allow read, write: if request.auth != null; }
    match /office_tasks/{doc}        { allow read, write: if request.auth != null; }
    match /office_settings/{doc}     { allow read, write: if request.auth != null; }
  }
}
```

---

## 4. 데이터 구조 (외부 AI · 메타 뮤즈 연동용)

오피스는 아래 JSON 구조로 데이터를 저장합니다. 키 이름은 그대로 두면 어떤 도구와도 맞물립니다.

```jsonc
/office/reservations/{id}
{
  "id": "res_lx2k9a",
  "date": "2026-12-17",          // YYYY-MM-DD
  "time": "18:00",               // HH:MM (24시간)
  "duration": 120,               // 분
  "customer": "이지혜",
  "phone": "",                   // 선택
  "service": "LED 80%",
  "channel": "owner",            // owner(정은주) | membership(회원권) | semi(반영구)
  "status": "booked",            // booked | inprogress | done | noshow | cancelled
  "memo": "두 번째 방문",
  "price": 39000,
  "createdAt": "2026-12-17T01:40:00.000Z",
  "updatedAt": "2026-12-17T01:40:00.000Z"
}

/office/customers/{id}
{
  "name": "김나현",
  "phone": "",
  "lastServiceDate": "2026-12-02",
  "lastService": "LED 연장",
  "retouchCheckedAt": "",        // 리터치 안내를 마친 시각 (ISO)
  "retouchNote": "오른쪽 보완",
  "memo": "",
  "history": [
    { "id": "h_x1", "date": "2026-12-02", "service": "LED 연장", "memo": "", "reservationId": "res_..." }
  ]
}

/office/memos/{id}
{ "date": "2026-12-17", "text": "12월 연말 새소식 등록", "time": "09:00" }

/office/tasks/{id}
{ "title": "김나현님 리터치 안내", "due": "2026-12-17", "kind": "retouch",
  "customerName": "김나현", "done": false, "doneAt": "" }

/office/settings        // 규정·공지 문구 (편집한 내용)
{ "rules": [ { "id": "deposit", "title": "예약금 안내", "body": "..." } ],
  "notices": [ ... ] }
```

### REST로 읽기 (Realtime Database)

```bash
# 규칙이 공개일 때
curl "https://<projectId>-default-rtdb.firebaseio.com/office/reservations.json"

# 로그인 토큰이 필요할 때 (규칙이 auth != null)
curl "https://<projectId>-default-rtdb.firebaseio.com/office/reservations.json?auth=<ID_TOKEN>"
```

---

## 5. 메타 뮤즈(Muse)와 함께 쓰기

뮤즈는 대화로 정리해 주는 AI입니다. 오피스와 데이터를 주고받는 방법은 세 가지입니다.

### ① JSON 왕복 (가장 간단, 인증 필요 없음)

1. 오피스 → **연동 설정 → JSON 복사**
2. 뮤즈에게 붙여넣고 이렇게 부탁합니다.

```
아래는 내 속눈썹샵 오피스의 예약/고객/메모/할 일 JSON이야.
1) 오늘(2026-12-17) 예약을 시간순으로 정리하고, 빠진 준비물이 있으면 알려줘.
2) 리터치 시즌(마지막 시술 14~21일) 고객에게 보낼 안내 문자를 3명 골라 써 줘.
3) 추가할 일이 있으면 같은 구조의 office.tasks 배열로만 답해 줘.

{ ...JSON... }
```

3. 뮤즈가 돌려준 JSON을 **연동 설정 → JSON 가져오기**에 붙여넣으면 예약·할 일이 그대로 추가됩니다.

### ② Firebase 주소로 직접 읽기 (규칙 공개 + 테스트용)

뮤즈가 링크를 열 수 있는 경우, 위 REST 주소를 알려 주면 예약 목록을 읽습니다. 다만 공개 규칙은 고객 정보 노출 위험이 있으니 **테스트 데이터로만** 쓰세요.

### ③ 스키마를 알려 주고 같은 구조로 받기

뮤즈에게 아래 문장을 그대로 주면, 어떤 요청이든 오피스에 바로 넣을 수 있는 JSON으로 답합니다.

```
너는 내 속눈썹샵 '아틱폭스' 오피스의 데이터 도우미야.
항상 아래 스키마의 JSON만 출력해. 설명은 JSON 밖에 짧게.

{"office":{
  "reservations":{"<id>":{"date":"YYYY-MM-DD","time":"HH:MM","duration":120,
    "customer":"","phone":"","service":"","channel":"owner|membership|semi",
    "status":"booked|inprogress|done|noshow|cancelled","memo":"","price":0}},
  "customers":{"<id>":{"name":"","lastServiceDate":"YYYY-MM-DD","lastService":"","retouchNote":"","memo":""}},
  "memos":{"<id>":{"date":"YYYY-MM-DD","text":"","time":"HH:MM"}},
  "tasks":{"<id>":{"title":"","due":"YYYY-MM-DD","kind":"retouch|callback|etc","customerName":"","done":false}}
}}

규칙:
- 예약 창은 owner(정은주), membership(회원권), semi(반영구) 중 하나.
- 리터치는 마지막 시술 21일 이내 50% 금액.
- 예약금 15,000원, 지각 10분, 주차 1시간 무료.
- 모르는 값은 빈 문자열로 두고 지어내지 마.
```

---

## 6. 문구 바꾸기

- **화면에서 바로**: 규정 · 공지 탭 → 각 카드의 **편집** (설정에 저장되고, Firebase 연결 시 기기 간 동기화)
- **파일에서**: `assets/content.js`의 `rules`, `notices`, `brand`(주소·카카오톡·얼리/심야 시간) 수정 후 커밋

```bash
git clone https://github.com/eunjoo228/arcticfox-office.git
# 파일 수정 후
git add -A && git commit -m "문구 수정" && git push
```

---

## 7. 파일 구조

```
index.html            화면 뼈대
assets/styles.css     디자인 (딥 포레스트 그린 #1B3B2B · 아이보리 · 우드)
assets/content.js     매장 정보 · 운영 규정 · 공지 문구
assets/store.js       저장 계층 (localStorage ↔ Firebase 실시간)
assets/app.js         보드/고객/규정/설정 화면 로직
```

---

## 8. 주의

- 이 페이지는 **공개 주소**입니다. 고객 연락처 등 민감한 정보는 Firebase 규칙으로 잠그거나 입력하지 마세요.
- Firebase 무료(Spark) 요금제로 충분합니다. 실시간 동시 접속 100명, 저장 1GB까지 무료입니다.
- 삭제한 예약은 되돌릴 수 없습니다. 중요한 시기에는 **파일로 내보내기**로 백업하세요.
