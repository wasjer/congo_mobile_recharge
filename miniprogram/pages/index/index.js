// index.js
const db = wx.cloud.database();

Page({
  data: {
    selectedAmount: null,
    phoneNumber: '',
  },
  
  selectAmount(e) {
    const amount = parseInt(e.currentTarget.dataset.amount);
    this.setData({
      selectedAmount: amount
    });
  },
  
  onPhoneInput(e) {
    this.setData({
      phoneNumber: e.detail.value
    });
  },
  
  confirmRecharge() {
    const { selectedAmount, phoneNumber } = this.data;
    
    // 校验：检查是否选择了金额
    if (!selectedAmount) {
      wx.showToast({
        title: '请选择充值金额',
        icon: 'none'
      });
      return;
    }
    
    // 校验：检查是否填写了手机号
    if (!phoneNumber || phoneNumber.trim() === '') {
      wx.showToast({
        title: '请输入手机号',
        icon: 'none'
      });
      return;
    }
    
    // 手机号格式验证
    const phoneRegex = /^[0-9]{9,12}$/;
    if (!phoneRegex.test(phoneNumber.trim())) {
      wx.showToast({
        title: '请输入正确的手机号',
        icon: 'none'
      });
      return;
    }
    
    wx.showLoading({
      title: '处理中...',
    });
    
    // 提交：向云数据库 orders 集合添加订单记录
    db.collection('orders').add({
      data: {
        amount: selectedAmount,
        phoneNumber: phoneNumber.trim(),
        status: 'PAID',
        createTime: db.serverDate(),
      },
      success: (res) => {
        wx.hideLoading();
        // 反馈：写入成功后，弹出'提交成功'提示
        wx.showToast({
          title: '提交成功',
          icon: 'success',
          duration: 2000
        });
        // 清空当前的输入框和选择状态
        this.setData({
          selectedAmount: null,
          phoneNumber: ''
        });
      },
      fail: (err) => {
        wx.hideLoading();
        console.error('添加订单失败：', err);
        wx.showToast({
          title: '提交失败，请稍后重试',
          icon: 'none'
        });
      }
    });
  },
  onClickPowerInfo(e) {
    const app = getApp();
    const index = e.currentTarget.dataset.index;
    const powerList = this.data.powerList;
    const selectedItem = powerList[index];
    
    // 检查是否跳过环境配置检测
    if (!selectedItem.skipEnvCheck && !app.globalData.env) {
      wx.showModal({
        title: "提示",
        content: "请在 `miniprogram/app.js` 中正确配置 `env` 参数",
      });
      return;
    }
    if (selectedItem.link) {
      wx.navigateTo({
        url: `../web/index?url=${selectedItem.link}&title=${selectedItem.title}`,
      });
    } else if (selectedItem.type) {
      wx.navigateTo({
        url: `/pages/example/index?envId=${this.data.selectedEnv?.envId}&type=${selectedItem.type}`,
      });
    } else if (selectedItem.page) {
      wx.navigateTo({
        url: `/pages/${selectedItem.page}/index`,
      });
    } else if (
      selectedItem.title === "数据库" &&
      !this.data.haveCreateCollection
    ) {
      this.onClickDatabase(powerList, selectedItem);
    } else {
      selectedItem.showItem = !selectedItem.showItem;
      this.setData({
        powerList,
      });
    }
  },

  jumpPage(e) {
    const { type, page } = e.currentTarget.dataset;
    console.log("jump page", type, page);
    if (type) {
      wx.navigateTo({
        url: `/pages/example/index?envId=${this.data.selectedEnv?.envId}&type=${type}`,
      });
    } else {
      wx.navigateTo({
        url: `/pages/${page}/index?envId=${this.data.selectedEnv?.envId}`,
      });
    }
  },

  onClickDatabase(powerList, selectedItem) {
    wx.showLoading({
      title: "",
    });
    wx.cloud
      .callFunction({
        name: "quickstartFunctions",
        data: {
          type: "createCollection",
        },
      })
      .then((resp) => {
        if (resp.result.success) {
          this.setData({
            haveCreateCollection: true,
          });
        }
        selectedItem.showItem = !selectedItem.showItem;
        this.setData({
          powerList,
        });
        wx.hideLoading();
      })
      .catch((e) => {
        wx.hideLoading();
        const { errCode, errMsg } = e;
        if (errMsg.includes("Environment not found")) {
          this.setData({
            showTip: true,
            title: "云开发环境未找到",
            content:
              "如果已经开通云开发，请检查环境ID与 `miniprogram/app.js` 中的 `env` 参数是否一致。",
          });
          return;
        }
        if (errMsg.includes("FunctionName parameter could not be found")) {
          this.setData({
            showTip: true,
            title: "请上传云函数",
            content:
              "在'cloudfunctions/quickstartFunctions'目录右键，选择【上传并部署-云端安装依赖】，等待云函数上传完成后重试。",
          });
          return;
        }
      });
  },
});
