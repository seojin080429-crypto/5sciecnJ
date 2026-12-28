// 영상 대본. 한 영상 = 조교 업무 하나. 단계: cap(자막) + click/type/spot(대상) + zoom(확대) + wait/hold(ms)
// 자막의 <em>은 하늘색 강조. 가짜 데이터(mock.js) 기준이에요. 순서 = 튜토리얼 탭에 보이는 순서.
const R = k => `.rail a[href="#${k}"]`;
export const VIDEOS = [
  { id: 'todo', title: '오늘 할 일 체크', hook: '출근하면 여기부터! 오늘 할 일을 한 번에 만들어요', start: '#home',
    steps: [
      { cap: '위쪽 막대의 <em>할 일</em> 버튼을 눌러요', click: '#todo-btn', zoom: 1.8, wait: 1400 },
      { cap: '반과 날짜를 확인하고', spot: '.todo-ctx', hold: 400 },
      { cap: '<em>즐겨찾기</em>를 누르면 할 일이 한 번에 생겨요', sub: '출석부·숙제 검사·채점·문자 발송', say: '즐겨찾기를 누르면, 출석부부터 문자 발송까지 할 일이 한 번에 생겨요.', click: '.todo-fav', wait: 1600 },
      { cap: '끝낸 일은 <em>체크</em>! 누가 몇 시에 했는지 남아요', click: '.todo-it:nth-child(1) input[type=checkbox]', wait: 1300 },
      { cap: '출결·숙제를 저장하면 <em>자동으로 체크</em>돼요', spot: '.todo-list', hold: 900 },
      { cap: '그 밖의 일은 직접 <em>추가</em>해요', type: '#todo-add input[name=t]', text: '교재 배부', wait: 400 },
      { click: '#todo-add button', wait: 1500 },
    ],
    recap: ['위쪽 막대 할 일 버튼', '즐겨찾기로 한 번에 만들기', '끝낸 일은 바로 체크'] },

  { id: 'attend', title: '출결 체크', hook: '수업 시작하면 제일 먼저! 30초면 끝나요', start: '#home',
    steps: [
      { cap: '왼쪽 메뉴에서 <em>출결</em>을 눌러요', click: R('attend'), wait: 1300 },
      { cap: '내 <em>담당 반</em> 카드를 골라요', sub: '조교는 배정된 반만 보여요', say: '내 담당 반 카드를 골라요. 조교는 배정된 반만 보여요.', click: '.cls-tile', wait: 1500 },
      { cap: '오늘 수업 <em>주차</em>가 자동으로 골라져 있어요', spot: '.wk-bar', zoom: 1.5, hold: 600 },
      { cap: '먼저 <em>모두 출석</em>을 눌러요', click: '#aall', zoom: 1.6, wait: 1200 },
      { cap: '안 온 학생만 <em>결석</em>으로 바꿔요', say: '오지 않은 학생만 결석으로 바꿔요.', click: '.att:nth-child(3) .as.absent', zoom: 1.5, wait: 900 },
      { cap: '늦게 온 학생은 <em>지각</em>', sub: '메모 칸에 사유를 적어 둘 수 있어요', say: '늦게 온 학생은 지각으로 바꿔요.', click: '.att:nth-child(5) .as.late', zoom: 1.5, wait: 900 },
      { cap: '마지막으로 꼭 <em>저장</em>!', sub: '저장 안 하면 기록이 남지 않아요', say: '마지막으로 꼭 저장! 저장 안 하면 기록이 남지 않아요.', click: '#asave', zoom: 1.6, wait: 1800 },
    ],
    recap: ['출결 → 담당 반 고르기', '모두 출석 → 안 온 학생만 바꾸기', '마지막에 꼭 저장'], outroSay: '이것만 기억하세요. 담당 반을 고르고, 모두 출석을 누른 뒤 오지 않은 학생만 바꾸고, 마지막에 꼭 저장!' },

  { id: 'homework', title: '숙제 검사', hook: '양호·미흡·미제출, 누르고 저장하면 끝', start: '#home',
    steps: [
      { cap: '왼쪽 메뉴에서 <em>숙제 검사</em>', click: R('homework'), wait: 1300 },
      { cap: '<em>담당 반</em>을 골라요', click: '.cls-tile', wait: 1500 },
      { cap: '숙제 이름은 지난 수업의 <em>다음 과제</em>로 미리 채워져요', spot: '#htitle', zoom: 1.5, hold: 700 },
      { cap: '대부분 해 왔으면 <em>모두 양호</em>', click: '#hall', zoom: 1.6, wait: 1100 },
      { cap: '덜 한 학생은 <em>미흡</em>', say: '덜 해 온 학생은 미흡으로 바꿔요.', click: '.att:nth-child(2) .as.hw-poor', zoom: 1.5, wait: 900 },
      { cap: '안 가져온 학생은 <em>미제출</em>', say: '안 가져온 학생은 미제출로 바꿔요.', click: '.att:nth-child(4) .as.hw-missing', zoom: 1.5, wait: 900 },
      { cap: '<em>저장</em>하면 리포트에 숙제 이행도로 들어가요', click: '#hsave', zoom: 1.6, wait: 1800 },
    ],
    recap: ['숙제 검사 → 담당 반', '모두 양호 → 미흡·미제출만 바꾸기', '저장하면 할 일도 자동 체크'] },

  { id: 'grades', title: '시험 답 입력·채점', hook: '학생 답만 넣으면 점수는 자동으로 나와요', start: '#home',
    steps: [
      { cap: '왼쪽 메뉴에서 <em>반별 성적</em>', click: R('grades'), wait: 1300 },
      { cap: '<em>담당 반</em>을 골라요', click: '.cls-tile', wait: 1500 },
      { cap: '<em>시험지</em>와 <em>날짜</em>를 확인하고', spot: '#rf', hold: 700 },
      { cap: '<em>답 입력하기</em>를 눌러요', click: '#rf button.solid', wait: 1800 },
      { cap: '학생 답을 <em>번호만 쭉</em> 입력해요', sub: '13524… 띄어쓰기 없이 넣어도 돼요', say: '학생 답을 번호만 쭉 입력해요. 띄어쓰기 없이 넣어도 돼요.', type: 'tbody tr:nth-child(1) [data-ans]', text: '13524135241352413524', delay: 45, zoom: 1.5, wait: 900 },
      { cap: '<em>Enter</em>를 누르면 다음 학생으로 넘어가요', say: '엔터를 누르면 다음 학생으로 넘어가요.', do: async page => { await page.keyboard.press('Enter'); await page.keyboard.type('13524135241352211524', { delay: 45 }); await page.waitForTimeout(900); } },
      { cap: '틀린 문항은 <em>바로 표시</em>되고 점수가 계산돼요', spot: 'tbody tr:nth-child(2)', zoom: 1.4, hold: 900 },
      { cap: '시험을 안 본 학생은 <em>결시</em>에 체크', say: '시험을 안 본 학생은 결시 칸에 체크해요.', click: 'tbody tr:nth-child(3) [data-abs]', zoom: 1.6, wait: 900 },
      { cap: '다 넣었으면 <em>저장</em>!', click: '#rsave', zoom: 1.6, wait: 1800 },
    ],
    recap: ['반별 성적 → 반 → 시험지·날짜', '답은 번호만 쭉, Enter로 다음 학생', '결시 체크하고 저장'], outroSay: '이것만 기억하세요. 반별 성적에서 시험지와 날짜를 고르고, 답은 번호만 쭉, 엔터로 다음 학생. 결시 체크하고 저장!' },

  { id: 'lessons', title: '수업 기록 남기기', hook: '오늘 배운 내용·과제·학생 피드백을 한곳에', start: '#home',
    steps: [
      { cap: '왼쪽 메뉴에서 <em>수업 관리</em>', click: R('lessons'), wait: 1600 },
      { cap: '<em>반</em>과 <em>수업 날짜</em>를 확인해요', spot: '#main .card >> nth=0', hold: 500 },
      { cap: '출결·숙제 진행 현황과 <em>바로 가기</em> 버튼', spot: '#lesson-body .card .bar', hold: 900 },
      { cap: '<em>배운 내용</em>을 적고', type: '#lesson-log textarea[name=learned]', text: '물질의 규칙성 — 주기율표와 원소의 주기성', delay: 40, zoom: 1.4, wait: 500 },
      { cap: '<em>다음 과제</em>도 적어요', sub: '숙제 검사 때 숙제 이름으로 쓰여요', type: '#lesson-log textarea[name=next_task]', text: '5주차 워크북 1~25번', delay: 50, zoom: 1.4, wait: 500 },
      { cap: '<em>저장</em>하면 학부모 리포트에 들어가요', click: '#lesson-log button.solid', zoom: 1.5, wait: 1500 },
      { cap: '학생 이름을 눌러 <em>피드백</em>을 남겨요', click: '#lesson-body details summary', wait: 1100 },
      { type: '#lesson-body details[open] textarea[name=feedback]', text: '오답 정리 꼼꼼히 잘함. 계산 실수만 주의!', delay: 40, zoom: 1.4, wait: 500 },
      { cap: '학생마다 따로 <em>저장</em>해요', click: '#lesson-body details[open] button.solid', zoom: 1.5, wait: 1600 },
    ],
    recap: ['수업 관리 → 반·날짜 확인', '배운 내용·다음 과제 적고 저장', '학생별 피드백도 각각 저장'] },

  { id: 'clinic', title: '클리닉 예약·참석 체크', hook: '학생 예약부터 참석 체크까지', start: '#home',
    steps: [
      { cap: '왼쪽 메뉴에서 <em>클리닉</em>', click: R('clinic'), wait: 1500 },
      { cap: '날짜별로 <em>클리닉 일정</em>이 보여요', spot: '#clist article', hold: 700 },
      { cap: '<em>학생 추가</em>로 예약해요', click: '#clist [data-a=add]', zoom: 1.6, wait: 2000 },
      { cap: '반 학생 목록에서 <em>골라요</em>', sub: '이름으로 검색해도 돼요', click: '.pk-s:has-text("박서연")', wait: 700 },
      { click: '#pk-ok', wait: 1600 },
      { cap: '클리닉이 끝나면 <em>참석</em>을 눌러요', click: '#clist article .cln-row:nth-child(1) [data-st=attended]', zoom: 1.6, wait: 1000 },
      { cap: '안 온 학생은 <em>불참</em>', say: '오지 않은 학생은 불참을 눌러요.', click: '#clist article .cln-row:nth-child(2) [data-st=absent]', zoom: 1.6, wait: 1400 },
    ],
    recap: ['클리닉 → 일정 확인', '학생 추가로 예약', '끝나면 참석·불참 체크'] },

  { id: 'files', title: '수업 자료 찾기', hook: '주간지·워크북·해설, 어디 있는지 헤매지 마세요', start: '#home',
    steps: [
      { cap: '왼쪽 메뉴에서 <em>자료 목록</em>', click: R('files'), wait: 1500 },
      { cap: '<em>종류</em>를 눌러 거르고', say: '자료 종류를 눌러서 골라 보고,', click: '#mat-cat label.chip:has-text("숙제")', zoom: 1.6, wait: 1100 },
      { cap: '<em>검색</em>창에 제목을 넣어요', type: '#mat-q', text: '워크북', delay: 90, zoom: 1.6, wait: 1000 },
      { cap: '자료 카드에서 <em>내려받기</em> 또는 <em>드라이브 열기</em>', say: '자료 카드에서 바로 내려받거나, 구글 드라이브에서 열어요.', spot: '#mat-list .library-card', zoom: 1.4, hold: 1200 },
    ],
    recap: ['자료 목록 → 종류로 거르기', '검색창에 제목 입력', '카드에서 내려받기'] },

  { id: 'worklog', title: '내 근무 기록', hook: '근무한 날, 그날 바로 적어 두세요', start: '#home',
    steps: [
      { cap: '왼쪽 메뉴 맨 아래 <em>내 근무 기록</em>', click: R('worklog'), wait: 1500 },
      { cap: '<em>근무일</em>은 오늘로 채워져 있어요', spot: '#pay-add .row', zoom: 1.3, hold: 500 },
      { cap: '<em>시작한 시각</em>을 넣고', type: '#pay-add [name=start]', text: '13:00', delay: 90, zoom: 1.5, wait: 400 },
      { cap: '<em>끝난 시각</em>을 넣어요', type: '#pay-add [name=end]', text: '21:00', delay: 90, zoom: 1.5, wait: 400 },
      { cap: '<em>기록 추가</em>!', click: '#pay-add button.solid', zoom: 1.6, wait: 1500 },
      { cap: '기간을 정해 <em>합계 시간</em>을 확인해요', sub: '금액은 적지 않아요. 내 기록은 나만 보여요', spot: '#pay-total', zoom: 1.6, hold: 900 },
    ],
    recap: ['내 근무 기록 → 시작·끝 시각', '기록 추가', '기간 합계 시간으로 확인'] },
];
