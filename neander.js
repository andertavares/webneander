//
// Inf.UFRGS - Simulador Arquitetura Neander 2024 - M.Johann & Chat GPT-4
//
// Version June 05 2024, 9:30pm
// - Updates borrowed from latest Ramses:
// - faster log; bigger export/import; load/download binary file;
//
// Missing, fix, to do:
// - test more and check any bug fixes listed in ramses.js
// - biblioteca de programas didáticos!

// Definições de opcodes
const OPCODES = {
  NOP: 0x00,
  STA: 0x10,
  LDA: 0x20,
  ADD: 0x30,
  OR: 0x40,
  AND: 0x50,
  NOT: 0x60,
  JMP: 0x80,
  JN: 0x90,
  JZ: 0xA0,
  HLT: 0xF0
};

// Destructuring - Assume-se que os OPCODES já foram definidos
const { NOP, STA, LDA, ADD, OR, AND, NOT, JMP, JN, JZ, HLT } = OPCODES;
let signedMode = true;  // em DEC, dados com sinal
let displayMode = "HEX";  // HEX ou DEC

// Nomes dos opcodes para exibição, se instrução tem endereço, e acessos
const opcodeNames = ["NOP", "STA", "LDA", "ADD", "OR", "AND", "NOT", "",
  "JMP", "JN", "JZ", "", "", "", "", "HLT"];
const UseOperand = [0,1,1,1,1,1,0,0, 1,1,1,0,0,0,0,0];
const memoryAccessByInstruction = [1,3,3,3,3,3,1,1,  2,2,2,1,1,1,1,1];

// Bit-format access functions
function OPCODE(i) { return (i & 0xF0); }

// Estado inicial do simulador
const INVALID = -1;
let accumulator = 0;  // Acumulador
let flagZ = true;     // Flag flagZ
let flagN = false; // Flag Negativo
let Memory = new Array(256).fill(0);  // Memória de 256 bytes inicializada com zeros
let Erased = new Array(256).fill(0);  // Memória de 256 bytes sempre com zeros
let PC = 0;  // Program Counter
let lastPC = INVALID;  // Program Counter in the last instruction
let RI = 0;  // Instruction register
let memEditPos = 128; // Este eh o cursor de edição do usuário, em cinza
let memEditContainer = null;  // Este é o container de memoria sendo editado no modal
let OpAddr = INVALID;
let breakPoint = 255;
let memoryAccessCounter = 0; // by Bruno Volkmer
let instructionCounter = 0; // by Bruno Volkmer

// Inicializar memória com um programa de teste qualquer

Memory.splice(0, 16,
  LDA, 128, ADD, 129, JZ, 15, STA, 255,
  JMP, 2, NOP, NOP, NOP, NOP, NOP, HLT,
);
Memory.splice(128, 8,
  10, 255, 30, 40, 50, 0, 0, 0,
);

// controle para rodar o programa até parar

let running = false; // Flag to control the execution
let stepDelay = 0;

// Atualização de Flags
function updateNZ() {
  flagZ = (accumulator === 0);
  flagN = ((accumulator & 0x80) !== 0);
}

// EXECUÇÃO DE UMA INSTRUÇÃO E CONTROLE DE RUNNING

function executeInstruction() {
  lastPC = PC;
  logResult("Executando PC=" + formatRegisterLog(PC) + ": " + disassemble(PC,true) );
  RI = Memory[PC++]; // Lê o opcode da posição atual e incrementa PC
  OpAddr = INVALID;
  switch (OPCODE(RI)) {
    case NOP: break;
    case STA: OpAddr = Memory[PC++];
      Memory[OpAddr] = accumulator;
      break;
    case LDA: OpAddr = Memory[PC++];
      accumulator = Memory[OpAddr];
      updateNZ();
      break;
    case ADD: OpAddr = Memory[PC++];
      accumulator = 0xFF & (accumulator + Memory[OpAddr]);
      updateNZ();
      break;
    case OR: OpAddr = Memory[PC++];
      accumulator = 0xFF & (accumulator | Memory[OpAddr]);
      updateNZ();
      break;
    case AND: OpAddr = Memory[PC++];
      accumulator = 0xFF & (accumulator & Memory[OpAddr]);
      updateNZ();
      break;
    case NOT: accumulator = 0xFF & (~accumulator);
      updateNZ();
      break;
    case JMP: PC = Memory[PC];
      break;
    case JN: if (flagN) PC = Memory[PC++]; else PC++;
      break;
    case JZ: if (flagZ) PC = Memory[PC++]; else PC++;
      break;
    case HLT: PC--; logResult("Instrução Halt - execução encerrada.");
      running = false;
      break;
    default: logResult("Instrução não implementada: " + opcodeNames[RI >> 4]);
      break;
  }
  if (PC === breakPoint)
    {
    logResult("Breakpoint atingido - execução interrompida.");
    running = false;
    }

  memoryAccessCounter += memoryAccessByInstruction[RI >> 4]
  instructionCounter += 1
  PC = PC & 0xFF;
  updateMemoryDisplay('leftMemory');
  updateMemoryDisplay('rightMemory');
  updateRegisters();

  // Schedule the next execution step
  if (running)
    setTimeout(executeInstruction, stepDelay); // Adjust the delay as needed
  else { // memory views, specially with smooth scrolling, should not be updated when running
    updateMemoryScroll('leftMemory', PC);
    if (OpAddr !== INVALID)
      updateMemoryScroll('rightMemory', OpAddr);
  }
}

function runProgram() {
  if (!running) {
    logResult("Running... ");
    running = true;
    executeInstruction();
  }
  else
    running = false;
}

// Função para adicionar uma linha ao log de resultados na página
function logResult(message) {
  const logElement = document.getElementById("log");
  const p = document.createElement('p');
  p.innerHTML = message;
  logElement.appendChild(p);
  logElement.scrollTop = logElement.scrollHeight;
}

// Apagar o log - chamada em Reset
function logClear() {
  const logElement = document.getElementById("log");
  logElement.innerHTML = "";
  logElement.scrollTop = logElement.scrollHeight;
}

// define as cores para marcar as posições de memória
function highlightCursorPC(memoryDiv, i) {
  if (i === memEditPos)
    memoryDiv.style.backgroundColor = '#eeeeee';  // cinza claro
  else
    memoryDiv.style.backgroundColor = '#ffffff';  // branco

  if (i === OpAddr)
    memoryDiv.style.backgroundColor = '#ddddff';  // azul claro

  if (i === PC)
    memoryDiv.style.backgroundColor = '#b0e0b0';  // verde claro

  if (i === breakPoint)
    memoryDiv.style.color = '#AA0000';  // BreakPoint em vermelho
  else
    memoryDiv.style.color = '#000000';  // letra default preto
}

// criar divs das células de memória com endereços para localizar click
function initializeMemoryDisplay(memoryID) {
  const memoryContainer = document.getElementById(memoryID);
  for (let i = 0; i < 256; i++)
    {
    const memoryDiv = document.createElement('div');
    const address = formatRegister(i);
    const content = formatData(Memory[i]);
    memoryDiv.className = 'memory-cell';
    memoryDiv.setAttribute('data-address', i.toString());
    memoryDiv.textContent = `${address}: ${content}`;
    memoryDiv.setAttribute("tabindex", "0");
    memoryContainer.appendChild(memoryDiv);
    }
}

// disassembler para mostrar os mnemônicos das instruções
function disassemble(address,log=false) {
  if (address === INVALID)
    return "(last instruction)";
  const i = address;
  const opcode = Memory[i] >> 4;
  let mnemonic = opcodeNames[opcode];
  if (UseOperand[opcode] === 1 && i < 255)
    mnemonic += " " + ((log===true) ? formatRegisterLog(Memory[i+1]) : formatRegister(Memory[i+1]) );
  return mnemonic;
}

// atualiza o conteúdo e as cores de uma janela de memória
function updateMemoryDisplay(memoryID) {
  const memoryContainer = document.getElementById(memoryID);
  const memoryDivs = memoryContainer.getElementsByClassName('memory-cell');

  for (let i = 0; i < memoryDivs.length; i++) {
    const memoryDiv = memoryDivs[i];
    const address = formatRegister(i);
    const content = formatData(Memory[i]);
    memoryDiv.innerHTML = `${address}: ${content}`;
    if (i === PC)
      memoryDiv.textContent = `→ ${memoryDiv.textContent}`;  // Adiciona uma seta à esquerda
    else
      memoryDiv.innerHTML = `&nbsp;&nbsp;${memoryDiv.textContent}`;
    }

  // Add OPCODES in the Left Memory View, starting from 0 and synching with PC
  if (memoryID == 'leftMemory')
    for (let i = 0; i < memoryDivs.length; i++) {
      const memoryDiv = memoryDivs[i];
      const opcode = Memory[i] >> 4;
      const mnemonic = disassemble(i);
      if (UseOperand[opcode] === 1) {
        if (PC !== (i + 1))
          ++i;
      }
      memoryDiv.textContent = `${memoryDiv.textContent} ${mnemonic}`;
    }
  updateMemoryHighlight(memoryID);
}

// atualiza somente as cores (cursores) de janela de memória
function updateMemoryHighlight(memoryID) {
  const memoryContainer = document.getElementById(memoryID);
  const memoryDivs = memoryContainer.getElementsByClassName('memory-cell');

  for (let i = 0; i < memoryDivs.length; i++)
    highlightCursorPC(memoryDivs[i], i);
}

// registra as funcoes de edicao de memoria
function setupMemoryContainer() {
  const leftMemory = document.getElementById('leftMemory');
  const rightMemory = document.getElementById('rightMemory');
  leftMemory.addEventListener('click', handleMemoryEvent);
  leftMemory.addEventListener('dblclick', setPCtoClick);
  leftMemory.addEventListener('keydown', handleMemoryEventKeyboard);
  rightMemory.addEventListener('click', handleMemoryEvent);
  rightMemory.addEventListener('keydown', handleMemoryEventKeyboard);
}

// processa click duplo antes de click simples
let clickTimer = 0;
function setPCtoClick(event)
  {
  if (event.target.matches('.memory-cell'))
    {
    clearTimeout(clickTimer);
    const address = parseInt(event.target.getAttribute('data-address'));
    logResult("PC alterado pelo operador para " +formatRegisterLog(address));
    if (address >=0 && address <256)
      PC = address;
    updateMemoryDisplay('leftMemory');	// update left
    updateMemoryScroll('leftMemory',PC);
    updateRegisters();
    }
  }

// Processa evento de click simples em posicao de memoria para edita-la
function handleMemoryEvent(event)
  {
  clearTimeout(clickTimer);
  clickTimer = setTimeout(function ()
    {
    // processa somente eventos em .memory-cell, nao em .memory (borda)
    if (event.target.matches('.memory-cell') && event.type === "click" )
      {
      const memoryCell = event.target;
      const memoryContainer = memoryCell.parentNode;
      memEditPos = parseInt(memoryCell.getAttribute('data-address'));
      memEditContainer = memoryContainer.id;  // this is a global var set to finish the prompt
    
      // atualiza cursor em cinza mostrando qual posição será editada
      updateMemEditCursors(memEditContainer, memEditPos);
    
      // atualiza o prompt modal com o endereço e o valor atual da memória
      document.getElementById('mem-edit-pos').textContent = formatRegister(memEditPos);
      const inputField = document.getElementById('promptInput');
      const val = Memory[memEditPos];
      inputField.value = formatData(val);
      inputField.select();

      // init dialog
      showPromptModal();
      }
    clickTimer = 0;
    }, 250); // this delay applies to single mouse click, to allow double clicks
  }

// processa evento de teclado com foco na memoria para edicao em sequencia
function handleMemoryEventKeyboard(event)
  {
  if ( event.target.matches('.memory') && (event.type === "keydown") &&
    (/^[0-9a-fA-F-]$|^Enter$/.test(event.key)) )
    {
    memEditContainer = event.target.id;  // this is a global var set to finish the prompt
    
    // atualiza cursor em cinza mostrando qual posição será editada
    updateMemEditCursors(memEditContainer, memEditPos);
    
    // atualiza o prompt modal com o endereço e o valor atual da memória
    document.getElementById('mem-edit-pos').textContent = formatRegister(memEditPos);
    const inputField = document.getElementById('promptInput');
    inputField.value = "";
    inputField.setSelectionRange(event.key.length, event.key.length);
        
    // init dialog
    showPromptModal();
    }
  }
  
// atualiza cursores de memória (highlighted) atualizando interface
function updateMemEditCursors(memEditContainer, pos)
  {
  requestAnimationFrame(() => // Use requestAnimationFrame to ensure the UI updates
      {
      setTimeout(() => // Delay the prompt to allow the UI to update
        {
        updateMemoryHighlight('leftMemory');	// update left
        updateMemoryHighlight('rightMemory');	// update right
        updateMemoryScroll(memEditContainer, pos);
        }, 0); // Timeout set to 0 ms, just to delay until after the current call stack clears
      });
  }

// atualiza o conteúdo de ambas as memórias após uma edição do usuário
function updateMemEditChanges(memEditContainer)
  {
  requestAnimationFrame(() => // Use requestAnimationFrame to ensure the UI updates
      {
      setTimeout(() => // Delay the prompt to allow the UI to update
        {
        updateMemoryDisplay('leftMemory');	// update left
        updateMemoryDisplay('rightMemory');	// update right
        }, 0); // Timeout set to 0 ms, just to delay until after the current call stack clears
      });
  }

// MODAL DE PROMPT PARA EDIÇÃO DE MEMÓRIA

function showPromptModal() {
    document.getElementById('promptModal').style.display = 'block';
    document.getElementById('promptInput').focus();
}

function submitPromptModal()
  {
  const newValue = document.getElementById('promptInput').value;
          
  if (newValue !== null)
      {
      const numericValue = parseData(newValue);
      if ( !isNaN(numericValue) )
        {
        Memory[memEditPos] = numericValue;
        memEditPos = 0xFF & (memEditPos + 1);
        }
      }
  // finished read and update
  updateMemEditChanges(memEditContainer);
  closePromptModal();
  }

function closePromptModal() {
    document.getElementById('promptModal').style.display = 'none';
    document.getElementById(memEditContainer).focus();
}

document.getElementById('promptInput').addEventListener('keydown', function(event) {
    if (event.key === "Enter") {  // Check if the Enter key was pressed
        submitPromptModal();      // Call the function to process the input and close the modal
    }
    if (event.key === "Escape") {  // Check if the ESC key was pressed
        closePromptModal();      // Just close
    }
});

// encontra a parte visível de uma janela de memória considerando scroll
function getVisibleMemoryRange(containerId) {
  const container = document.getElementById(containerId);
  const elements = container.getElementsByClassName('memory-cell');

  if (elements.length === 0)
    return { first: NaN, last: NaN, count: 0 }; // No elements to process

  // Altura de um único elemento, assumindo que todos têm a mesma altura
  const elementHeight = elements[1].offsetTop - elements[0].offsetTop;
  const scrollTop = container.scrollTop; // - container.offsetTop;  // Posição atual da rolagem
  const containerHeight = container.clientHeight;  // Altura visível do contêiner

  /* logResult(" e[0].offsetTop " + elements[0].offsetTop
          + " e[1].offsetTop " + elements[1].offsetTop
          + " e[128].offsetTop " + elements[128].offsetTop
          + " c.scrollTop " + container.scrollTop
          + " cH " + containerHeight ); */

  // Calcular o índice do primeiro elemento visível e ajusta
  let firstVisibleIndex = Math.min(elements.length - 1, Math.floor(scrollTop / elementHeight));
  // logResult("init firstVisibleIndex " + firstVisibleIndex);
  while (elements[firstVisibleIndex].offsetTop > scrollTop)
    if (firstVisibleIndex > 0) --firstVisibleIndex; else break;
  while (elements[firstVisibleIndex].offsetTop < scrollTop)
    if (firstVisibleIndex < (elements.length - 1)) ++firstVisibleIndex; else break;
  // logResult("final firstVisibleIndex " + firstVisibleIndex);

  // Calcular o índice do último elemento visível [ajustar se necessario, TEST CHECK]
  let lastVisibleIndex = firstVisibleIndex + Math.floor(containerHeight / elementHeight) - 1;

  // Retorna o número de elementos visíveis e os índices
  return {
    first: firstVisibleIndex,
    last: lastVisibleIndex,
    count: lastVisibleIndex - firstVisibleIndex + 1
  };
}

// atualiza scroll de uma janela de memória deixanto uma posição de interesse visível
function updateMemoryScroll(memoryID, activePos)
  {
  let visibleRange = getVisibleMemoryRange(memoryID);
  
  if (activePos < visibleRange.first) {
    const newpos = (activePos>0) ? activePos - 1 : activePos;
    scrollToAddress(memoryID, newpos);
    }
  if (activePos > visibleRange.last) {
    const newpos = (activePos>0) ? activePos - 1 : activePos;
    scrollToAddress(memoryID, newpos);
    }
  }

// executa efetivamente o scroll
function scrollToAddress(memoryDivId, address) {
  // logResult("scrolling to " + address);
  const memoryContainer = document.getElementById(memoryDivId);
  const memoryDivs = memoryContainer.getElementsByTagName('div');  // Cada endereço em um <div> separado
  const targetElement = memoryDivs[address];
  // targetElement.scrollIntoView();   // This work but aligns the whole page
  memoryContainer.scrollTop = targetElement.offsetTop - (memoryDivs[0].offsetTop / 2);
}

// inicialização, chamada na carga da página
window.onload = function () {
document.getElementById("quickref1").innerHTML = quickRefHex;
  initializeMemoryDisplay('leftMemory');
  initializeMemoryDisplay('rightMemory');
  setupMemoryContainer();
  resetAll();
};

// When the user clicks anywhere outside of the modal, close it
window.onclick = function(event) {
  const modal = document.getElementById("promptModal");
  if (event.target == modal) {
    modal.style.display = "none";
  }
}

// exibe número em texto conforme formato hexadecimal ou decimal
function formatRegister(number) {
  if (displayMode === "HEX")
    return number.toString(16).padStart(2, '0').toUpperCase();  // Returns the number in hexadecimal
  else
    return number.toString();  // Returns the number in decimal
}

// exibe número em texto conforme formato hexadecimal ou decimal incluindo prefixo para o log
function formatRegisterLog(number) {
    if (displayMode === "HEX")
        return ("0x"+number.toString(16).padStart(2, '0').toUpperCase());  // Returns in hexadecimal
    else
        return number.toString();  // Returns the number in decimal
}

// exibe dado (memória / AC): em decimal, como inteiro com sinal (complemento de 2)
function formatData(number) {
  if (displayMode === "HEX" || !signedMode)
    return formatRegister(number);
  return (number > 127 ? number - 256 : number).toString();
}

// lê dado digitado no formato atual; em decimal aceita negativos (-128..255)
function parseData(text) {
  const value = parseInt(text, displayMode === "HEX" ? 16 : 10);
  return isNaN(value) ? value : clampValue(value < 0 ? Math.max(value, -128) + 256 : value);
}

function clampValue(value) {
  return Math.max(0, Math.min(255, value));
}

// atualiza na página o valor atual dos registradores e contadores
function updateRegisters() {
  document.getElementById('pcInput').value = formatRegister(PC);
  document.getElementById('accumulatorInput').value = formatData(accumulator);
  document.getElementById('riInput').value = formatRegister(RI);
  document.getElementById('lastMnemonic').textContent = disassemble(lastPC);
  document.getElementById('nFlag').checked = flagN;
  document.getElementById('zFlag').checked = flagZ;
  displayBinary('binaryAC', accumulator);
  displayBinary('binaryPC', PC);
  document.getElementById('breakPoint').value = formatRegister(breakPoint);
  document.getElementById('instruction-counter').textContent = instructionCounter;
  document.getElementById('access-counter').textContent = memoryAccessCounter;
  document.getElementById('mem-edit-pos').textContent = formatRegister(memEditPos);
}

// REGISTRO DE LISTENERS (além do modal / prompt acima)

document.getElementById('pcInput').addEventListener('change', function () {
  PC = clampValue(parseInt(this.value, displayMode === "HEX" ? 16 : 10));
  updateMemoryDisplay('leftMemory');
  updateMemoryDisplay('rightMemory');
  updateMemoryScroll('leftMemory', PC);
  updateRegisters();
});

document.getElementById('accumulatorInput').addEventListener('change', function () {
  accumulator = parseData(this.value);
  updateNZ();
  updateRegisters();
});

document.getElementById('breakPoint').addEventListener('change', function () {
  breakPoint = clampValue(parseInt(this.value, displayMode === "HEX" ? 16 : 10));
  updateMemoryDisplay('leftMemory');
  updateMemoryDisplay('rightMemory');
});

function changeSignedMode(checked) {
  signedMode = checked;
  updateMemoryDisplay('leftMemory');
  updateMemoryDisplay('rightMemory');
  updateRegisters();
}

function changeDisplayMode() {
  displayMode = (displayMode === "HEX" ? "DEC" : "HEX");
    if (displayMode === "HEX")
      document.getElementById("quickref1").innerHTML = quickRefHex;
    else
      document.getElementById("quickref1").innerHTML = quickRefDec;
      
  updateMemoryDisplay('leftMemory');
  updateMemoryDisplay('rightMemory');
  updateRegisters();
}

// reset é chamada na inicialização e no botão de reset

function resetAllButton() {
  resetAll();
  logClear();
}

function resetAll() {
  PC = 0;
  lastPC = INVALID;
  OpAddr = INVALID;
  RI = 0;
  accumulator = 0;
  flagZ = true;
  flagN = false;
  memEditPos = 128;
  breakPoint = 255;
  instructionCounter = 0
  memoryAccessCounter = 0
  updateMemoryDisplay('leftMemory');
  updateMemoryDisplay('rightMemory');
  updateMemoryScroll('leftMemory', PC);
  scrollToAddress('rightMemory', memEditPos);   // alinhar em 128 mesmo se já estava na tela
  updateRegisters();
}

// mostra os números em binário como pequenos LEDs
function displayBinary(displayID, value) {
  const binaryDisplay = document.getElementById(displayID);
  const binaryString = value.toString(2).padStart(8, '0'); // Convert number to binary, padded to 8 bits

  binaryDisplay.innerHTML = ''; // Clear existing display

  // Create a dot for each bit
  for (let bit of binaryString) {
    const dot = document.createElement('div');
    dot.className = 'dot';
    if (bit === '1')
      dot.classList.add('on');

    binaryDisplay.appendChild(dot);
  }
}

// MODAL PARA EXPORTAR E IMPORTAR MEMORIA

function formatMemory(memory) {
  // return memory.join(', ');
  result = "";
  for (let i=0; i<256; i+=8)
    {
    result += memory.slice(i,i+8).join(', ');
    if ((i+8)%16 ===0)
      {
      if (i<240)
        result += ",\n";
      }
    else
      result += ", \t";
    if (i===120)
      result += "\n";
    }
    return result;
}

function eraseMemoryModal() {
  document.getElementById('memoryTextarea').value = formatMemory(Erased);
}

// Não fecha janela em caso de erro, senão usuário não pode consertar
// corrigida última vírgula (que assumia que há um elemento após)

function importMemory(MemoryString) {
    const memoryElements = MemoryString.split(',');
    if (memoryElements[memoryElements.length-1].trim()==="")
      memoryElements.pop();
      
    const newMemoryValues = memoryElements.map(Number);
    if (newMemoryValues.length === 256 && newMemoryValues.every(num => !isNaN(num) && num >= 0 && num <= 255)) {
      Memory = newMemoryValues;  // Update the Memory array
      updateMemoryDisplay('leftMemory');
      updateMemoryDisplay('rightMemory');
    } else {
      alert("Invalid Memory data. Ensure there are exactly 256 numbers, each between 0 and 255.");
      return false;
    }
  return true;
}

function openMemoryModal() {
    // Populate textarea with current Memory data
    document.getElementById('memoryTextarea').value = formatMemory(Memory);
    document.getElementById('memoryModal').style.display = 'block';
    document.getElementById('memoryTextarea').focus();
}

// DEBUG why this function is not being called with the same file
function submitMemoryModal() {
    const newValue = document.getElementById('memoryTextarea').value;
    if (importMemory(newValue))  // This function processes the input and updates Memory
      {
      resetAll();
      closeMemoryModal();
      }
}

function closeMemoryModal() {
    // document.getElementById('inputLoadMem').value="";
    document.getElementById('memoryModal').style.display = 'none';
}

let downloadFileName = "neander.mem";
function downloadMemoryModal() {
    const MemoryString = document.getElementById('memoryTextarea').value;
    const newMemoryValues = MemoryString.split(',').map(Number);
    if (newMemoryValues.length === 256 && newMemoryValues.every(num => !isNaN(num) && num >= 0 && num <= 255))
      {
      // Convert the numbers to a binary buffer using 16-bit big-endian format
      let buffer = new ArrayBuffer(4 + newMemoryValues.length * 2);
      let view = new DataView(buffer);

      // create header
      view.setUint8(0, 3);
      view.setUint8(1, 78);
      view.setUint8(2, 68);
      view.setUint8(3, 82);

      // copy memory
      for (let i = 0; i < newMemoryValues.length; i++) {
          view.setUint16(4 + i * 2, newMemoryValues[i], true); // true for little-endian
      }

      // Create a Blob from the buffer
      let blob = new Blob([buffer], { type: 'application/octet-stream' });
            
      // Asks for a filename
      const newFileName = prompt(`Digite o nome do arquivo:`,downloadFileName);

      if (newFileName !==null)
        {
            // Create a link element to trigger the download
            let link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = newFileName;
            downloadFileName = newFileName;

            // Append the link to the body
            document.body.appendChild(link);

            // Programmatically click the link to trigger the download
            link.click();

            // Remove the link from the document
            document.body.removeChild(link);
        }
      }
    else
      alert("Invalid Memory data. Ensure there are exactly 256 numbers, each between 0 and 255.");
     
 }

document.getElementById('inputLoadMem').addEventListener("change", handleFiles, false);

function handleFiles() {
  const fileList = this.files; /* now you can work with the file list */
  const reader = new FileReader();
  logResult("Loading file "+fileList[0].name);
  reader.onload = () => { listBinaryFile(reader.result); };
  reader.onerror = () => { logResult( "Erro lendo arquivo "+fileList[0].name); };
  reader.readAsArrayBuffer(fileList[0]);
}

function listBinaryFile(array) {
  var text="";
  const size = array.byteLength;
  const header = new Int8Array(array,0,4);
  const data = new Uint16Array(array,4);
  logResult(size + " bytes read, " + data.length +" 16-bit integers data");
  
  if (header[0] !== 3 || header[1] !== 78 || header[2] !== 68 || header[3] !== 82)
    logResult("Não identificado cabeçalho correto para binário de memória Neander");
  else
    document.getElementById('memoryTextarea').value = formatMemory(data);
}

document.getElementById('memoryTextarea').addEventListener('keydown', processTabEsc);
document.getElementById('memoryTextarea').closeSpecific = function() { closeMemoryModal(); };
document.getElementById('exportImportBtn').addEventListener('click', openMemoryModal);

// Processa Tab e Escape - para Modais de Export/Import e ASM
// usa funcao closeSpecific que deve ter sido adicionada no elemento DOM

function processTabEsc(e) {
  if (e.key == 'Tab')
    {
    e.preventDefault();
    var start = this.selectionStart;
    var end = this.selectionEnd;

    // set textarea value to: text before caret + tab + text after caret
    this.value = this.value.substring(0, start) +
      "\t" + this.value.substring(end);

    // put caret at right position again
    this.selectionStart =
      this.selectionEnd = start + 1;
    }
  if (e.key == "Escape")
    this.closeSpecific();
}

// Quick Reference Section and Help window

function openHelpWindow()
  {
  alert(helpMessage);
  }
  
const quickRefHex = "\
    NOP:&nbsp; 00<br> \
    STA:&nbsp; 10 end<br> \
    LDA:&nbsp; 20 end<br> \
    ADD:&nbsp; 30 end<br> \
    OR :&nbsp; 40 end<br> \
    AND:&nbsp; 50 end<br> \
    NOT:&nbsp; 60<br> \
    JMP:&nbsp; 80 end<br> \
    JN :&nbsp; 90 end<br> \
    JZ :&nbsp; A0 end<br> \
    HLT:&nbsp; F0";

const quickRefDec = "\
    NOP: &nbsp; 0<br> \
    STA: &nbsp;16 end<br> \
    LDA: &nbsp;32 end<br> \
    ADD: &nbsp;48 end<br> \
    OR : &nbsp;64 end<br> \
    AND: &nbsp;80 end<br> \
    NOT: &nbsp;96<br> \
    JMP: 128 end<br> \
    JN : 144 end<br> \
    JZ : 160 end<br> \
    HLT: 240";
    
const helpMessage = "\
Registradores AC e PC podem ser editados:\n\
- clique sobre eles e insira novo valor;\n\
\n\
Edição da memória:\n \
- clique simples edita uma posição\n\
  (use ESC ou clique fora para sair sem alterar);\n\
- após editar um valor, digite outros diretamente para\n\
  inserir em endereços subsequentes;\n\
- clique duplo na memória esquerda seta PC na posição;\n\
\n\
Para apagar memória:\n\
- use Export/Import->Erase e Import;\n\
\n\
Legenda:\n\
- verde= PC (próxima instrução);\n\
- azul= operando da última instrução;\n\
- cinza claro= posição de edição;\n\
- texto vermelho= posição do BreakPoint;\n\
\n\
Janela de memória esquerda segue PC;\n\
Janela de memória direita segue operando;\n\
Janelas de memória somente seguem em passo a passo;\
";

// END OF FILE
