// ==========================================
// 전역 상태 관리 (Global State Management)
// ==========================================
let filesArray = []; // 사용자가 선택한 파일 객체들을 담을 배열 (순서가 중요함)

// DOM 요소 참조
const fileInput = document.getElementById('files');
const listContainer = document.getElementById('sortable-list');
const makeBtn = document.getElementById('makeBtn');

// ==========================================
// 1. 이벤트 리스너 & 초기화 (Event Listeners)
// ==========================================

// 파일 선택 시 배열에 추가
fileInput.addEventListener('change', (e) => {
  const newFiles = Array.from(e.target.files);
  // 기존 목록 뒤에 새 파일 추가
  filesArray = filesArray.concat(newFiles);
  renderList();
  // 동일 파일 재선택 가능하도록 input 초기화
  fileInput.value = '';
});

// PDF 병합 버튼 클릭
makeBtn.addEventListener('click', async () => {
  if (filesArray.length === 0) {
    alert('병합할 파일을 선택해주세요.');
    return;
  }
  await mergeFiles();
});

// 삭제 버튼 기능 (HTML onclick에서 접근 가능하도록 window 객체에 할당)
window.removeFile = (index) => {
  filesArray.splice(index, 1); // 배열에서 해당 인덱스 제거
  renderList(); // UI 다시 그리기
};

// ==========================================
// 2. UI 렌더링 (UI Rendering Logic)
// ==========================================
function renderList() {
  listContainer.innerHTML = ''; // 기존 목록 초기화

  if (filesArray.length === 0) {
    listContainer.innerHTML = `
      <li style="padding:15px; text-align:center; color:#999; font-size:0.9rem;">
        파일을 선택하면 여기에 추가됩니다.
      </li>`;
    return;
  }

  filesArray.forEach((file, index) => {
    const li = document.createElement('li');
    li.className = 'file-item';
    li.draggable = true; // 드래그 가능 속성
    li.dataset.index = index; // 현재 인덱스 저장

    li.innerHTML = `
      <span class="file-name">≡ ${index + 1}. ${file.name}</span>
      <span class="remove-btn" onclick="removeFile(${index})">삭제</span>
    `;

    // 드래그 앤 드롭 이벤트 바인딩
    addDragEvents(li);
    
    listContainer.appendChild(li);
  });
}

// ==========================================
// 3. 드래그 앤 드롭 로직 (Drag & Drop Logic)
// ==========================================
let dragStartIndex;

function addDragEvents(li) {
  li.addEventListener('dragstart', function(e) {
    dragStartIndex = +this.dataset.index;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });

  li.addEventListener('dragover', function(e) {
    e.preventDefault(); // Drop 허용을 위해 필수
    e.dataTransfer.dropEffect = 'move';
  });

  li.addEventListener('dragenter', function() {
    this.classList.add('over');
  });

  li.addEventListener('dragleave', function() {
    this.classList.remove('over');
  });

  li.addEventListener('dragend', function() {
    this.classList.remove('dragging');
    // 모든 항목의 하이라이트 제거
    document.querySelectorAll('.file-item').forEach(item => item.classList.remove('over'));
  });

  li.addEventListener('drop', function(e) {
    e.stopPropagation();
    const dragEndIndex = +this.dataset.index;
    swapItems(dragStartIndex, dragEndIndex);
    this.classList.remove('over');
  });
}

// 배열 순서 변경 함수
function swapItems(fromIndex, toIndex) {
  const itemToMove = filesArray[fromIndex];
  filesArray.splice(fromIndex, 1); // 기존 위치에서 제거
  filesArray.splice(toIndex, 0, itemToMove); // 새 위치에 삽입
  renderList(); // UI 업데이트
}

// ==========================================
// 4. PDF 병합 비즈니스 로직 (Core Business Logic)
// ==========================================
async function mergeFiles() {
  try {
    // UI 상태 변경 (로딩 중)
    makeBtn.innerText = 'PDF 합체진화 중...';
    makeBtn.disabled = true;

    const { PDFDocument } = PDFLib;
    const pdfDoc = await PDFDocument.create();

    // 사용자가 정렬한 순서(filesArray)대로 순회하며 병합
    for (const file of filesArray) {
      const arrayBuffer = await file.arrayBuffer();

      if (file.type === 'application/pdf') {
        const donorPdf = await PDFDocument.load(arrayBuffer);
        const copiedPages = await pdfDoc.copyPages(donorPdf, donorPdf.getPageIndices());
        copiedPages.forEach((page) => pdfDoc.addPage(page));
      } else if (file.type.startsWith('image/')) {
        let image;
        if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
          image = await pdfDoc.embedJpg(arrayBuffer);
        } else if (file.type === 'image/png') {
          image = await pdfDoc.embedPng(arrayBuffer);
        } else {
          continue; // 지원하지 않는 이미지 포맷은 스킵
        }
        
        const page = pdfDoc.addPage([image.width, image.height]);
        page.drawImage(image, {
          x: 0, y: 0,
          width: image.width, height: image.height,
        });
      }
    }

    // 파일 생성 및 다운로드 트리거
    const pdfBytes = await pdfDoc.save();
    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    // 파일명 생성: merged_YYYY-MM-DDTHH-mm-ss.pdf
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.download = `merged_${timestamp}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    alert('PDF 병합이 완료되었습니다!');

  } catch (err) {
    console.error(err);
    alert('오류가 발생했습니다: ' + err.message);
  } finally {
    // UI 상태 복구
    makeBtn.innerText = 'PDF 만들기';
    makeBtn.disabled = false;
  }
}

// ==========================================
// 5. 전체 초기화 (Reset Logic)
// ==========================================
const resetBtn = document.getElementById('resetBtn');

resetBtn.addEventListener('click', () => {
  // 실수로 누르는 것을 방지하기 위한 확인 절차
  if (filesArray.length > 0 && confirm('목록을 모두 지우고 초기화하시겠습니까?')) {
    filesArray = [];       // 데이터 초기화
    renderList();          // 화면 비우기
    fileInput.value = '';  // 파일 선택 기록 초기화
  }
});