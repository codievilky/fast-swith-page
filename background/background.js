// 标签页历史记录
class TabHistoryNode {
  constructor(tab) {
    this.id = tab.id;
    this.windowId = tab.windowId;
    this.url = tab.url;
    this.title = tab.title;
    this.prev = null;
    this.next = null;
  }
}

class TabHistory {
  constructor(maxSize = 50) {
    this.head = null;  // 最新的节点
    this.tail = null;  // 最旧的节点
    this.current = null;  // 当前节点
    this.size = 0;
    this.maxSize = maxSize;
    this.idToNode = new Map();  // tabId 到节点的映射
    this.urlToNode = new Map();  // url 到节点的映射，用于去重
    this.saveTimer = null;  // 用于防抖的计时器
    console.log('TabHistory 初始化完成，最大容量:', maxSize);

    this.load();
  }

  // 序列化历史记录为普通对象
  serialize() {
    const nodes = [];
    let node = this.head;
    let currentId = this.current?.id;
    
    while (node) {
      nodes.push({
        id: node.id,
        windowId: node.windowId,
        url: node.url,
        title: node.title
      });
      node = node.next;
    }

    const serializedData = {
      nodes,
      currentId,
      size: this.size,
      timestamp: Date.now()
    };
    
    console.log('序列化历史记录:', serializedData);
    return serializedData;
  }

  // 从序列化数据恢复历史记录
  deserialize(data) {
    console.log('开始反序列化数据:', data);
    
    if (!data || !data.nodes || !Array.isArray(data.nodes)) {
      console.warn('反序列化失败: 无效的数据格式');
      return;
    }

    // 检查时间戳，如果超过6小时就不恢复了（用于处理异常关闭的情况）
    if (data.timestamp && Date.now() - data.timestamp > 6 * 60 * 60 * 1000) {
      console.warn('反序列化取消: 数据已过期');
      return;
    }

    this.head = null;
    this.tail = null;
    this.current = null;
    this.size = 0;
    this.idToNode.clear();
    this.urlToNode.clear();

    let prevNode = null;
    for (const nodeData of data.nodes) {
      const node = new TabHistoryNode({
        id: nodeData.id,
        windowId: nodeData.windowId,
        url: nodeData.url,
        title: nodeData.title
      });

      if (!this.head) {
        this.head = node;
      } else {
        prevNode.next = node;
        node.prev = prevNode;
      }

      if (nodeData.id === data.currentId) {
        this.current = node;
      }

      this.idToNode.set(node.id, node);
      this.urlToNode.set(node.url, node);
      prevNode = node;
      this.size++;
    }

    this.tail = prevNode;
    console.log('反序列化完成，当前大小:', this.size);
  }

  // 保存历史记录到存储
  async save() {
    // 如果已经有一个计时器在运行，清除它
    if (this.saveTimer) {
      return;
    }

    // 设置一个新的计时器，10秒后执行保存操作
    this.saveTimer = setTimeout(async () => {
      try {
        const serializedData = this.serialize();
        console.log('开始保存历史记录');
        await chrome.storage.local.set({
          tabHistory: serializedData
        });
        console.log('历史记录保存成功');
      } catch (e) {
        console.error('保存历史记录失败:', e);
      } finally {
        this.saveTimer = null;
      }
    }, 10000);  // 10秒延迟
  }

  // 从存储加载历史记录
  async load() {
    try {
      console.log('开始加载历史记录');
      const { tabHistory } = await chrome.storage.local.get('tabHistory');
      console.log('从存储中读取的历史记录:', tabHistory);
      
      if (tabHistory) {
        this.deserialize(tabHistory);
      } else {
        console.log('没有找到保存的历史记录');
      }
      // 如果没有历史记录，初始化当前标签页
      if (this.size === 0) {
        console.log('没有历史记录，初始化当前标签页');
        const tabs = chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs.length > 0) {
          console.log('添加当前活动标签页到历史记录:', tabs[0]);
          this.addTab(tabs[0]);
        }
      }
    } catch (e) {
      console.error('加载历史记录失败:', e);
    }
  }

  // 从链表中移除节点
  #removeNode(node) {
    // 从映射中移除
    this.idToNode.delete(node.id);
    this.urlToNode.delete(node.url);

    // 如果是当前节点，移动到前一个或后一个节点
    if (this.current === node) {
      this.current = node.prev || node.next;
    }

    // 从链表中移除节点
    if (node.prev) node.prev.next = node.next;
    if (node.next) node.next.prev = node.prev;
    if (node === this.head) this.head = node.next;
    if (node === this.tail) this.tail = node.prev;

    this.size--;
  }

  // 将节点移动到头部
  #moveToHead(node) {
    if (node === this.head) return;

    // 从当前位置移除
    if (node.prev) node.prev.next = node.next;
    if (node.next) node.next.prev = node.prev;
    if (node === this.tail) this.tail = node.prev;

    // 插入到头部
    node.next = this.head;
    node.prev = null;
    if (this.head) this.head.prev = node;
    this.head = node;
    if (!this.tail) this.tail = node;
  }

  async addTab(tab) {
    // 检查是否已存在相同 URL 的标签页
    const existingNode = this.urlToNode.get(tab.url);
    if (existingNode) {
      // 如果是当前标签页，不做任何操作
      if (existingNode.id === this.current?.id) {
        return;
      }
      // 将已存在的节点移动到头部，并更新其 ID
      this.#removeNode(existingNode);
    }

    const newNode = new TabHistoryNode(tab);
    this.idToNode.set(tab.id, newNode);
    this.urlToNode.set(tab.url, newNode);

    if (!this.head) {
      // 第一个节点
      this.head = this.tail = this.current = newNode;
      this.size = 1;
      await this.save();
      return;
    }

    // 将新节点插入到头部
    newNode.next = this.head;
    this.head.prev = newNode;
    this.head = newNode;
    
    if (this.current) {
      const currentNode = this.current;
      // 从原位置移除当前节点
      if (currentNode.prev) currentNode.prev.next = currentNode.next;
      if (currentNode.next) currentNode.next.prev = currentNode.prev;
      if (currentNode === this.tail) this.tail = currentNode.prev;
      
      // 将当前节点插入到新节点后面
      currentNode.next = newNode.next;
      currentNode.prev = newNode;
      if (newNode.next) newNode.next.prev = currentNode;
      newNode.next = currentNode;
    }

    this.current = newNode;
    this.size++;

    // 如果超过最大长度，移除尾部节点
    if (this.size > this.maxSize) {
      const oldTail = this.tail;
      this.tail = this.tail.prev;
      this.tail.next = null;
      this.idToNode.delete(oldTail.id);
      this.urlToNode.delete(oldTail.url);
      this.size--;
    }

    await this.save();
  }

  async removeTab(tabId) {
    const node = this.idToNode.get(tabId);
    if (!node) return;

    this.#removeNode(node);
    await this.save();
  }

  async navigate(direction) {
    if (!this.current || this.size <= 1) return false;

    const nextNode = direction === 'back' ? this.current.next : this.current.prev;
    if (!nextNode) return false;

    try {
      // 检查标签页是否还存在
      const tab = await chrome.tabs.get(nextNode.id);
      // 激活标签页
      await chrome.tabs.update(tab.id, { active: true });
      this.current = nextNode;
      return true;
    } catch (e) {
      // 标签页不存在，移除它并继续尝试
      await this.removeTab(nextNode.id);
      return this.navigate(direction);
    }
  }
}

const tabHistory = new TabHistory(50);


// 监听标签页激活事件
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    tabHistory.addTab(tab);
  } catch (e) {
    console.error('标签页激活事件处理错误:', e);
  }
});

// 监听标签页关闭事件
chrome.tabs.onRemoved.addListener((tabId) => {
  tabHistory.removeTab(tabId);
});

// 处理历史导航
async function navigateHistory(direction) {
  await tabHistory.navigate(direction);
}

// 监听命令
chrome.commands.onCommand.addListener(async (command) => {
  try {
    if (command === 'tab-history-back') {
      await navigateHistory('back');
      return;
    }
    if (command === 'tab-history-forward') {
      await navigateHistory('forward');
      return;
    }
    
    const { configs } = await chrome.storage.sync.get('configs');
    const index = parseInt(command.split('-').pop());
    const config = configs[index];
    
    if (!config) return;
    
    const url = config.url;
    const tabs = await chrome.tabs.query({});
    
    // 查找匹配的标签页
    const matchingTabs = tabs.filter(tab => {
      try {
        const tabUrl = new URL(tab.url);
        const configUrl = new URL(url);
        return tabUrl.hostname === configUrl.hostname && 
               tabUrl.port === configUrl.port;
      } catch (e) {
        console.error('URL解析错误:', e);
        return false;
      }
    });
    
    if (matchingTabs.length === 0) {
      // 创建新标签
      await chrome.tabs.create({ url });
    } else {
      // 切换到匹配的标签
      const activeTab = matchingTabs.find(tab => tab.active);
      const targetTab = activeTab ? 
        matchingTabs[(matchingTabs.indexOf(activeTab) + 1) % matchingTabs.length] :
        matchingTabs[0];
      
      await chrome.tabs.update(targetTab.id, { active: true });
    }
  } catch (e) {
    console.error('命令处理错误:', e);
    // 如果是扩展上下文失效错误，尝试重新初始化
    if (e.message.includes('Extension context invalidated')) {
      await initializeExtension();
    }
  }
});

// 初始化扩展
async function initializeExtension() {
  try {
    console.log('开始初始化扩展');
    
    // 加载配置
    const { configs } = await chrome.storage.sync.get('configs');
    console.log('加载的配置:', configs);
    
    if (!configs) {
      console.log('没有找到配置，创建默认配置');
      const defaultConfigs = [{ shortcut: '', url: '' }];
      await chrome.storage.sync.set({ configs: defaultConfigs });
      console.log('默认配置已保存');
    }
    
    console.log('扩展初始化完成');
  } catch (e) {
    console.error('初始化错误:', e);
  }
}

// 监听扩展安装和更新
chrome.runtime.onInstalled.addListener(async () => {
  console.log('扩展已安装或更新，开始初始化');
  await initializeExtension();
});

// 监听扩展启动（浏览器打开时）
chrome.runtime.onStartup.addListener(async () => {
  console.log('浏览器已启动，开始初始化');
  // 清除旧的历史记录
  console.log('清除旧的历史记录');
  await chrome.storage.local.remove('tabHistory');
  await initializeExtension();
});

// 监听浏览器关闭事件
chrome.windows.onRemoved.addListener(async (windowId) => {
  // 检查是否还有其他窗口
  const windows = await chrome.windows.getAll();
  if (windows.length === 0) {
    console.log('最后一个窗口关闭，清除历史记录');
    await chrome.storage.local.remove('tabHistory');
  }
});