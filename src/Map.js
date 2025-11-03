import React, { useState } from 'react';
import axios from 'axios';
import _ from 'lodash';
import nanoid from 'nanoid';
import classNames from 'classnames';

const e = React.createElement;
let svgNS = 'http://www.w3.org/2000/svg';

/** 
let mapCache = {
	svg: null,
	root: null
};
*/
let mapCache = null;

/**
 * BUILDING: /^\w{2}-\w{2}$/, (eg. DG-U1)
 * FLOOR: /^\w{2}-\w{2}-F\d{2}$/, (eg. DG-U1-F01)
 * ROOM: /^\w{2}-\w{2}-\d{1,2}-\w\d{1,4}R$/, (eg. DG-U1-F01-A303R)
 */
class Map extends React.Component {
	constructor() {
		super();
		this.patterns = {
			building: /^\w{2}-\w{2}$/,
			floor: /^\w{2}-\w{2}-F\d{2}$/,
			// room: /^\w{2}-\w{2}-\w\d{1,2}-\w{1,2}\d{1,4}R$/,
			room: /^\w{2}-\w{2}-\w\d{1,2}-[A-Za-z]([0-9])+_([0-9])+$/,
			device: /^[a-z0-9-]{20,}$/
		};
		this.styles = {
			roomAlarm: { fill: '#f3715c' },
			roomActive: { fill: '#F7D775' },
			roomDeactive: { fill: '#EFEADD' },
			deviceOnline: { fill: '#2C7CF6' },
			deviceDeonline: { fill: '#889CAB' }
		};
	}

	walk(el) {
		if (!this.props.selectedFloors) return;
		let id = el.getAttribute('id');

		let resultReactElement = null;
		let props = {};
		let children = [];

		// 预先处理floor,如果不在floors直接pass
		if (id && id.match(this.patterns.floor)) {
			if (!this.props.selectedFloors.includes(id)) {
				props.visibility = 'hidden';
			}
		}

		_.each(el.attributes, attr => {
			let k = attr.name;

			if (k.startsWith('xmlns')) return;
			if (['line-spacing'].includes(k)) return;

			if (k === 'class') { k = 'className'; }

			// change xxx-yyy-zzz to xxxYyyZzz
			if (k.includes('-')) {
				let slices = k.split('-');
				let newSlices = [slices[0]];
				for (let i = 1; i < slices.length; ++i) {
					let slice = slices[i];
					slice = slice.charAt(0).toUpperCase() + slice.slice(1);
					newSlices.push(slice);
				}
				k = newSlices.join('');
			}

			if (k.startsWith('xlink')) {
				k = k.replace('xlink:', '');
			}

			props[k] = attr.value;

			if (el.tagName === 'text') {
				delete props.id;
			}
		});

		// 判断是否可以被选择
		// BUILDING: DG-U1
		// ROOM: DG-U1-1-A101R
		// DEVICE: d3c04b13-7979-4c73-9730-f26bc3d64579
		if (el.tagName !== 'text' && id && id.match(this.patterns.device)) {
			let device = _.find(this.props.devices, device => device.code === id);
			props.style = device && device.online ? this.styles.deviceOnline : this.styles.deviceDeonline;

			props.onClick = e => {
				e.stopPropagation();
				this.props.onSelectedDevice(props.id);
			};
		}

		if (el.tagName !== 'text' && id && id.match(this.patterns.building)) {
			props.onClick = e => {
				e.stopPropagation();
				this.props.onSelectedBuilding(props.id);
			};
		}

		if (el.tagName !== 'text' && id && id.match(this.patterns.room)) {
			let room = _.find(this.props.rooms, room => room.code === id);
			props.style = room && room.alarm ? this.styles.roomAlarm : (room && room.active ? this.styles.roomActive : this.styles.roomDeactive);

			props.onClick = e => {
				e.stopPropagation();
				let id = _.last(props.id.split('-'));
				this.props.onSelectedRoom(id);
			};
		}

		_.each(el.children, child => {
			let x = this.walk(child);
			if (x) { children.push(x); }
		});

		if (children.length === 0 && el.innerHTML) {
			children = el.innerHTML;
		}

		// 处理选中
		if (el.id && el.id === this.props.selectedSpace) {
			props.strokeWidth = 2;
		}

		if (el.id && el.id === this.props.selectedDevice) {
			props.strokeWidth = 0.8;
		}

		resultReactElement = e(el.tagName, props, children);
		return resultReactElement;
	}

	render() {
		let reactSVGElement = null;

		if (mapCache) {
			reactSVGElement = this.walk(mapCache.root);
		}

		let svgClass = classNames({
			grab: !this.props.isGrabbing,
			grabbing: this.props.isGrabbing
		});

		let icStyles = {
			offline: { fill: '#aaa' },
			online: { fill: '#929CDC' },
			active: { fill: '#6AB355' },
			alarm: { fill: '#D85040' }
		};

		return (
			<svg
				id="__map"
				ref={this.props.svgRef}
				className={svgClass}
				width='3840px'
				height='2160px'
				viewBox='0 0 7840 4160'
				preserveAspectRatio="xMidYMid meet"
				style={{ background: '#CCE6C8', borderLeft: '1px solid #ddd', position: 'absolute', zIndex: -99 }}
				onWheel={e => this.props.onWheel(e)}
				onMouseMove={e => this.props.onMouseMove(e)}
				onMouseUp={e => this.props.onMouseUp(e)}
				onMouseDownCapture={e => this.props.onMouseDown(e)}>
				<g transform={this.props.transform} onClick={() => {
					// deselected all
					this.props.onSelectedBuilding(null);
					this.props.onSelectedRoom(null);
				}}>
					<g transform={`rotate(${this.props.rotate} 3840 2160)`}>
						{reactSVGElement}
					</g>
				</g>
			</svg>
		);
	}
}

let hoc = (WrappedComponent) => {
	return class EnhancedComponent extends React.Component {
		constructor() {
			super();
			this.svgRef = React.createRef();
			this.state = { ready: false };
			this.devices = [];
			this.patterns = {
				floor: /^\w{2}-\w{2}-F\d{2}$/,
				device: /^[a-z0-9-]{20,}$/
			};
		}

		async componentDidMount() {
			await this.load(this.props.src);
		}

		async shouldComponentUpdate(nextProps, nextState) {
			if (nextProps.src !== this.props.src) {
				mapCache = null;
				this.setState({ ready: false });
				await this.load(nextProps.src);
				return true;
			}

			if (nextProps.ready === true ||
				nextProps.scale !== this.props.scale ||
				nextProps.selectedFloors !== this.props.selectedFloors ||
				nextProps.devices !== this.props.devices ||
				nextProps.selectedSpace !== this.props.selectedSpace ||
				nextProps.rooms !== this.props.rooms ||
				nextProps.device !== this.props.device ||
				nextProps.isGrabbing !== this.props.isGrabbing) {
				return true;
			}

			return false;
		}

		async load(src) {
			// only load once
			if (!mapCache) {
				// let mapUri = `${window.location.origin}${this.props.src}`;
				let response = await axios.get(src);

				var parser = new DOMParser();
				let xmlDoc = parser.parseFromString(response.data, 'text/xml');

				let doc = xmlDoc.documentElement;
				if (doc.tagName === 'html') {
					// svg xml error
					return;
				}

				let root = document.createElementNS(svgNS, 'g');
				root.setAttribute('id', 'root');

				for (let each of doc.children) {
					if (['title', 'desc'].includes(each.tagName)) continue;
					root.appendChild(each);
				}

				this.walk(root);

				let floors = [];
				this.getFloors(root, floors);
				floors = _.map(floors, x => x.getAttribute('id'));

				mapCache = {
					svg: doc,
					root,
					floors
				};

				this.getDevices(mapCache.root);

				// this.props.setDevices(this.devices);
			}

			let viewBox = mapCache.svg.getAttribute('viewBox');
			let svgElement = this.svgRef.current;
			let rect = svgElement.getBoundingClientRect();

			let info = {
				client: { w: rect.width, h: rect.height },
				content: { w: Number.parseInt(viewBox.split(/\s+|,/)[2]), h: Number.parseInt(viewBox.split(/\s+|,/)[3]) },
				floors: mapCache.floors
			};
			// this.props.onLoaded(info);

			this.setState({ ready: true });
		}

		getDevices(el) {
			let id = el.getAttribute('id');

			let resultReactElement = null;
			let props = {};
			let children = [];

			if (id && id.match(this.patterns.floor)) {
				if (!this.props.selectedFloors.includes(id)) {
					props.visibility = 'hidden';
				}
			}

			_.each(el.attributes, attr => {
				let k = attr.name;

				if (k.startsWith('xmlns')) return;
				if (['line-spacing'].includes(k)) return;

				if (k === 'class') { k = 'className'; }

				// change xxx-yyy-zzz to xxxYyyZzz
				if (k.includes('-')) {
					let slices = k.split('-');
					let newSlices = [slices[0]];
					for (let i = 1; i < slices.length; ++i) {
						let slice = slices[i];
						slice = slice.charAt(0).toUpperCase() + slice.slice(1);
						newSlices.push(slice);
					}
					k = newSlices.join('');
				}

				if (k.startsWith('xlink')) {
					k = k.replace('xlink:', '');
				}

				props[k] = attr.value;

				if (el.tagName === 'text') {
					delete props.id;
				}
			});

			if (el.tagName !== 'text' && id && id.match(this.patterns.device)) {
				if (!_.includes(this.devices, id)) {
					this.devices.push(id);
				}
			}

			if (id === 'ZO-A1-F1-A1_105') {
				console.log(id)

			}

			_.each(el.children, child => {
				let x = this.getDevices(child);
				if (x) { children.push(x); }
			});

			if (children.length === 0 && el.innerHTML) {
				children = el.innerHTML;
			}

			resultReactElement = e(el.tagName, props, children);
			return resultReactElement;
		}

		getFloors(el, result) {
			let id = el.getAttribute('id');
			if (id && id.match(/^\S+-\S+-F\d+$/)) {
				result.push(el);
			}

			_.each(el.children, child => {
				this.getFloors(child, result);
			});
		}

		/**
		 * 给所有node加上id，为后续react element的key做准备
		 */
		walk(el) {
			el.setAttribute('key', nanoid(6));

			_.each(el.children, child => {
				let x = this.walk(child);
			});
		}

		render() {
			return <WrappedComponent svgRef={this.svgRef} ready={this.state.ready} {...this.props} />;
		}
	};
};

export default hoc(Map);
