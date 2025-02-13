let configs = [];

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
  const result = await chrome.storage.sync.get('configs');
  configs = result.configs || [{ url: '' }];
  renderConfigs();
  
  document.getElementById('addConfig').addEventListener('click', addConfig);
  document.getElementById('saveConfig').addEventListener('click', saveConfigs);
  document.getElementById('useCurrentPage').addEventListener('click', useCurrentPage);
});

// 渲染配置列表
async function renderConfigs() {
  const container = document.getElementById('configList');
  container.innerHTML = '';
  
  // 获取所有已配置的快捷键
  const commands = await chrome.commands.getAll();
  const shortcuts = {};
  commands.forEach(cmd => {
    if (cmd.name.startsWith('switch-tab-')) {
      const index = parseInt(cmd.name.split('-').pop());
      shortcuts[index] = cmd.shortcut || `#${index + 1}`;
    }
  });
  
  configs.forEach((config, index) => {
    const item = document.createElement('div');
    item.className = 'config-item';
    
    // 添加序号/快捷键标签
    const label = document.createElement('span');
    label.className = 'config-label';
    label.textContent = shortcuts[index] || `#${index + 1}`;
    
    // 添加上移按钮
    const upBtn = document.createElement('button');
    upBtn.className = 'move-btn';
    upBtn.innerHTML = '↑';
    upBtn.title = '上移';
    upBtn.style.display = index > 0 ? 'block' : 'none';
    
    // 添加下移按钮
    const downBtn = document.createElement('button');
    downBtn.className = 'move-btn';
    downBtn.innerHTML = '↓';
    downBtn.title = '下移';
    downBtn.style.display = index < configs.length - 1 ? 'block' : 'none';
    
    const urlInput = document.createElement('input');
    urlInput.className = 'url-input';
    urlInput.value = config.url;
    urlInput.placeholder = '输入URL';
    
    const removeBtn = document.createElement('button');
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = '删除';
    removeBtn.style.display = configs.length > 1 ? 'block' : 'none';
    
    // URL输入事件
    urlInput.addEventListener('input', (e) => {
      configs[index].url = e.target.value;
    });
    
    // 上移按钮事件
    upBtn.addEventListener('click', () => moveConfig(index, 'up'));
    
    // 下移按钮事件
    downBtn.addEventListener('click', () => moveConfig(index, 'down'));
    
    // 删除按钮事件
    removeBtn.addEventListener('click', () => removeConfig(index));
    
    const buttonsContainer = document.createElement('div');
    buttonsContainer.className = 'move-buttons';
    buttonsContainer.appendChild(upBtn);
    buttonsContainer.appendChild(downBtn);
    
    item.appendChild(label);
    item.appendChild(buttonsContainer);
    item.appendChild(urlInput);
    item.appendChild(removeBtn);
    container.appendChild(item);
  });
  
  // 控制添加按钮的显示
  const addButton = document.getElementById('addConfig');
  addButton.style.display = configs.length >= 8 ? 'none' : 'block';
}

// 添加配置
function addConfig() {
  if (configs.length < 8) {
    configs.push({ url: '' });
    renderConfigs();
  }
}

// 删除配置
function removeConfig(index) {
  if (configs.length > 1) {
    configs.splice(index, 1);
    renderConfigs();
  }
}

// 保存配置
async function saveConfigs() {
  try {
    // 验证配置
    if (!configs.every(config => config.url)) {
      alert('请完整填写所有URL');
      return;
    }
    
    // 保存配置到存储
    await chrome.storage.sync.set({ configs });
    
    // 直接关闭配置页面
    window.close();
    
  } catch (e) {
    console.error('保存配置错误:', e);
    alert('保存配置失败，请重试');
  }
}

// 使用当前页面
async function useCurrentPage() {
  if (configs.length >= 8) {
    alert('最多只能配置8个网站');
    return;
  }
  
  // 获取当前活动标签页
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab?.url) {
    alert('无法获取当前页面URL');
    return;
  }
  
  try {
    const urlObj = new URL(tab.url);
    // 构建基础URL（scheme + host + port）
    const baseUrl = `${urlObj.protocol}//${urlObj.host}`;
    
    // 如果没有配置，使用第一个空配置
    if (configs[0].url === '') {
      configs[0].url = baseUrl;
      renderConfigs();
      return;
    }
    
    // 检查是否已存在相同的URL配置
    const existingConfig = configs.find(config => {
      try {
        const configUrl = new URL(config.url);
        return configUrl.protocol === urlObj.protocol && configUrl.host === urlObj.host;
      } catch {
        return false;
      }
    });
    
    if (existingConfig) {
      alert('该页面已经配置过了');
      return;
    }
    
    // 添加新配置
    configs.push({ url: baseUrl });
    renderConfigs();
    
  } catch (e) {
    alert('URL格式无效');
    console.error(e);
  }
}

// 移动配置
function moveConfig(index, direction) {
  if (direction === 'up' && index > 0) {
    // 上移
    [configs[index], configs[index - 1]] = [configs[index - 1], configs[index]];
    renderConfigs();
  } else if (direction === 'down' && index < configs.length - 1) {
    // 下移
    [configs[index], configs[index + 1]] = [configs[index + 1], configs[index]];
    renderConfigs();
  }
}