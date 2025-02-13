chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "performAction") {
    console.log("收到来自popup的消息");
    // 在这里添加您想要的功能
  }
}); 