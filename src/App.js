import './App.css';
import React from 'react';
import { Chart } from '@antv/g2';
import _ from 'lodash';

let index = 0;

class App extends React.Component {
  componentDidMount() {
    if (index === 1) return;
    index += 1;

    // 左下为【0:0】坐标，右上为[div.width,div.height]，值都为0，固定热力图范围
    let data = [
      { "g": 0, "l": 0, "tmp": 0 },
      { "g": 175, "l": 345, "tmp": 958 },
      { "g": 77, "l": 465, "tmp": 699 },
      { "g": 620, "l": 151, "tmp": 426 },
      { "g": 1000, "l": 800, "tmp": 0 },
    ];
    const chart = new Chart({
      container: 'container',
      autoFit: true,
      height: 800,
      padding: [0, 30, 60, 30]
    });
    chart.data(data);
    chart.scale({
      tmp: { nice: true }
    });
    // 是否显示鼠标冒泡
    chart.tooltip({
      title:'人数',
      showTitle: true
    });
    // chart.tooltip(false);
    chart.axis(false);
    chart.legend(false);
    chart.heatmap()
      .position('g*l')
      .color('tmp', '#F51D27-#FA541C-#FF8C12-#FFC838-#FAFFA8-#80FF73-#12CCCC-#1890FF-#6E32C2');  // 色值
    chart.annotation().image({
      // start: ['min', 'max'],
      // end: ['max', 'min'],
      // src: './1.svg',
    });
    chart.render();
  }

  render() {
    return (
      <div style={{ position: 'absolute', overflow: 'hidden' }}>
        <div id='container' style={{ width: 1000, height: 600, position: 'absolute', zIndex: 99, top: 100, left: 200 }} />
        <img src='./1.svg' style={{ width: '100%', height: '100%' }} />
      </div>
    );
  }
}

export default App;