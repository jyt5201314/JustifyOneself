// 初始化场景、相机和渲染器
const isMobile = /Mobi|Android|iPhone/i.test(navigator.userAgent);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x000000, 0.0008); // 添加黑色雾气，增加景深感

// 添加光源，让 3D 物体有立体感
const ambientLight = new THREE.AmbientLight(0x555555);
scene.add(ambientLight);

const pointLight = new THREE.PointLight(0xffffff, 1, 0);
pointLight.position.set(0, 0, 0);
scene.add(pointLight);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 2000); // 增加远裁剪面
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });

renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(isMobile ? Math.min(1.5, window.devicePixelRatio) : window.devicePixelRatio);
document.getElementById('canvas-container').appendChild(renderer.domElement);

// 相机位置
camera.position.z = 100; // 拉远相机，看更多星星

// 使用 Canvas 生成圆形纹理
function getTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.2, 'rgba(255, 255, 255, 0.8)');
    gradient.addColorStop(0.5, 'rgba(255, 255, 255, 0.2)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
    const texture = new THREE.Texture(canvas);
    texture.needsUpdate = true;
    return texture;
}

// ---------------------------------------------------------
// 1. 增强版星空 (ShaderMaterial)
// ---------------------------------------------------------
const starsGeometry = new THREE.BufferGeometry();
const starsCount = isMobile ? 8000 : 15000;

const posArray = new Float32Array(starsCount * 3);
const colorsArray = new Float32Array(starsCount * 3);
const sizesArray = new Float32Array(starsCount);
const shiftArray = new Float32Array(starsCount); // 用于闪烁相位偏移

// 更贴近真实星色分布：白、微黄、淡橙、淡蓝
const color1 = new THREE.Color(0xbfd7ff); // 柔蓝
const color2 = new THREE.Color(0xffffff); // 纯白
const color3 = new THREE.Color(0xfff1c1); // 暖白
const color4 = new THREE.Color(0xffd1a1); // 橙黄
const color5 = new THREE.Color(0xbad4ff); // 淡蓝

for(let i = 0; i < starsCount; i++) {
    // 随机位置
    const r = 100 * Math.cbrt(Math.random());
    const theta = Math.random() * 2 * Math.PI;
    const phi = Math.acos(2 * Math.random() - 1);
    
    posArray[i*3] = r * Math.sin(phi) * Math.cos(theta);
    posArray[i*3+1] = r * Math.sin(phi) * Math.sin(theta);
    posArray[i*3+2] = r * Math.cos(phi);
    
    // 随机颜色
    const colorType = Math.random();
    let color;
    if (colorType > 0.85) color = color1;         // 15%
    else if (colorType > 0.7) color = color2;    // 15%
    else if (colorType > 0.5) color = color3;    // 20%
    else if (colorType > 0.3) color = color4;    // 20%
    else color = color5;                         // 30%
    
    colorsArray[i*3] = color.r;
    colorsArray[i*3+1] = color.g;
    colorsArray[i*3+2] = color.b;

    // 随机大小
    const mag = Math.pow(Math.random(), 3); // 偏向小星，偶尔出现亮星
    sizesArray[i] = 0.4 + mag * 2.0;

    // 随机闪烁相位
    shiftArray[i] = Math.random() * Math.PI;
}

starsGeometry.setAttribute('position', new THREE.BufferAttribute(posArray, 3));
starsGeometry.setAttribute('color', new THREE.BufferAttribute(colorsArray, 3));
starsGeometry.setAttribute('size', new THREE.BufferAttribute(sizesArray, 1));
starsGeometry.setAttribute('shift', new THREE.BufferAttribute(shiftArray, 1));

// 自定义 Shader 材质
const starsMaterial = new THREE.ShaderMaterial({
    uniforms: {
        time: { value: 0 },
        pointTexture: { value: getTexture() }
    },
    vertexShader: `
        attribute float size;
        attribute float shift;
        varying vec3 vColor;
        uniform float time;
        void main() {
            vColor = color;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            
            // 基础大小 + 闪烁效果 (sin函数随时间变化)
            float blink = sin(time * 2.0 + shift);
            gl_PointSize = size * (10.0 / -mvPosition.z) * (1.0 + blink * 0.3);
            
            gl_Position = projectionMatrix * mvPosition;
        }
    `,
    fragmentShader: `
        uniform sampler2D pointTexture;
        varying vec3 vColor;
        void main() {
            gl_FragColor = vec4(vColor, 1.0);
            gl_FragColor = gl_FragColor * texture2D(pointTexture, gl_PointCoord);
            if (gl_FragColor.a < 0.1) discard;
        }
    `,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    vertexColors: true
});

const starMesh = new THREE.Points(starsGeometry, starsMaterial);
scene.add(starMesh);

// 额外远层星空
const farStarsGeometry = new THREE.BufferGeometry();
const farStarsCount = isMobile ? 3000 : 6000;
const farPosArray = new Float32Array(farStarsCount * 3);
const farColorsArray = new Float32Array(farStarsCount * 3);
const farSizesArray = new Float32Array(farStarsCount);
const farShiftArray = new Float32Array(farStarsCount);
for(let i=0;i<farStarsCount;i++){
    const r = 180 * Math.cbrt(Math.random());
    const theta = Math.random() * 2 * Math.PI;
    const phi = Math.acos(2 * Math.random() - 1);
    farPosArray[i*3] = r * Math.sin(phi) * Math.cos(theta);
    farPosArray[i*3+1] = r * Math.sin(phi) * Math.sin(theta);
    farPosArray[i*3+2] = r * Math.cos(phi);
    const c = Math.random() > 0.5 ? color1 : color3;
    farColorsArray[i*3] = c.r;
    farColorsArray[i*3+1] = c.g;
    farColorsArray[i*3+2] = c.b;
    farSizesArray[i] = Math.random() * 1.5 + 0.3;
    farShiftArray[i] = Math.random() * Math.PI;
}
farStarsGeometry.setAttribute('position', new THREE.BufferAttribute(farPosArray, 3));
farStarsGeometry.setAttribute('color', new THREE.BufferAttribute(farColorsArray, 3));
farStarsGeometry.setAttribute('size', new THREE.BufferAttribute(farSizesArray, 1));
farStarsGeometry.setAttribute('shift', new THREE.BufferAttribute(farShiftArray, 1));
const farStarMesh = new THREE.Points(farStarsGeometry, starsMaterial);
scene.add(farStarMesh);

// ---------------------------------------------------------
// Milky Way 带状星海
// ---------------------------------------------------------
function randomNormal(){
    let u = 0, v = 0;
    while(u === 0) u = Math.random();
    while(v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

const milkyGeometry = new THREE.BufferGeometry();
const milkyCount = isMobile ? 6000 : 12000;
const milkyPos = new Float32Array(milkyCount * 3);
const milkyColors = new Float32Array(milkyCount * 3);
const milkySizes = new Float32Array(milkyCount);
const milkyShift = new Float32Array(milkyCount);

const axis = new THREE.Vector3(0.2, 0.9, 0.3).normalize();
const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1), axis);
const R = 160;
const T = 35;

for(let i=0;i<milkyCount;i++){
    const t = Math.random() * Math.PI * 2;
    const radial = randomNormal() * (T * 0.5);
    const out = randomNormal() * (T * 0.25);
    let x = Math.cos(t) * (R + radial);
    let y = Math.sin(t) * (R + radial);
    let z = out;
    const p = new THREE.Vector3(x,y,z).applyQuaternion(q);
    milkyPos[i*3] = p.x;
    milkyPos[i*3+1] = p.y;
    milkyPos[i*3+2] = p.z;

    const csel = Math.random();
    const c = csel > 0.6 ? color2 : (csel > 0.3 ? color1 : color3);
    milkyColors[i*3] = c.r;
    milkyColors[i*3+1] = c.g;
    milkyColors[i*3+2] = c.b;

    const mag = Math.pow(Math.random(), 2.5);
    milkySizes[i] = 0.5 + mag * 1.5;
    milkyShift[i] = Math.random() * Math.PI;
}

milkyGeometry.setAttribute('position', new THREE.BufferAttribute(milkyPos, 3));
milkyGeometry.setAttribute('color', new THREE.BufferAttribute(milkyColors, 3));
milkyGeometry.setAttribute('size', new THREE.BufferAttribute(milkySizes, 1));
milkyGeometry.setAttribute('shift', new THREE.BufferAttribute(milkyShift, 1));

const milkyMesh = new THREE.Points(milkyGeometry, starsMaterial);
scene.add(milkyMesh);

// ---------------------------------------------------------
// 2. 流星系统 (Shooting Stars)
// ---------------------------------------------------------
class ShootingStar {
    constructor() {
        this.geometry = new THREE.BufferGeometry();
        // 两个点：头和尾
        this.positions = new Float32Array(6); 
        this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
        
        this.material = new THREE.LineBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.8
        });
        
        this.mesh = new THREE.Line(this.geometry, this.material);
        this.reset();
        scene.add(this.mesh);
    }

    reset() {
        // 随机起点 (在远处)
        const x = (Math.random() - 0.5) * 200;
        const y = (Math.random() - 0.5) * 200;
        const z = (Math.random() - 0.5) * 200;
        
        this.startPos = new THREE.Vector3(x, y, z);
        
        // 随机方向 (向某个方向划过)
        this.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 2, // x 方向速度
            -(Math.random() * 2 + 1),  // y 方向总是向下
            (Math.random() - 0.5) * 2  // z 方向速度
        ).normalize().multiplyScalar(Math.random() * 2 + 2); // 速度大小

        this.positions[0] = this.startPos.x;
        this.positions[1] = this.startPos.y;
        this.positions[2] = this.startPos.z;
        this.positions[3] = this.startPos.x; // 初始尾部和头部重合
        this.positions[4] = this.startPos.y;
        this.positions[5] = this.startPos.z;
        
        this.mesh.visible = false;
        
        // 随机延迟发射
        this.delay = Math.random() * 5; 
        this.life = 0;
        this.maxLife = 50 + Math.random() * 50; // 存活帧数
        this.tailLength = 0;
    }

    update(deltaTime) {
        if (this.delay > 0) {
            this.delay -= deltaTime;
            return;
        }

        if (!this.mesh.visible) this.mesh.visible = true;

        // 更新头部位置
        this.positions[0] += this.velocity.x;
        this.positions[1] += this.velocity.y;
        this.positions[2] += this.velocity.z;

        // 更新尾部位置 (带有拖尾效果)
        // 尾部慢慢追赶头部，形成长度
        if (this.tailLength < 15) {
            this.tailLength += 0.5;
        }
        
        const tailPos = new THREE.Vector3(this.positions[0], this.positions[1], this.positions[2]);
        // 尾部位置 = 头部位置 - 速度方向 * 长度
        const drag = this.velocity.clone().normalize().multiplyScalar(this.tailLength);
        this.positions[3] = tailPos.x - drag.x;
        this.positions[4] = tailPos.y - drag.y;
        this.positions[5] = tailPos.z - drag.z;

        this.geometry.attributes.position.needsUpdate = true;

        this.life++;
        
        // 渐隐效果
        if (this.life > this.maxLife - 20) {
            this.material.opacity -= 0.05;
        }

        // 超出生命周期或移出视野太远，重置
        if (this.life > this.maxLife || this.material.opacity <= 0) {
            this.material.opacity = 0.8;
            this.reset();
        }
    }
}

const shootingStars = [];
for(let i=0; i<(isMobile ? 3 : 5); i++) {
    shootingStars.push(new ShootingStar());
}

// ---------------------------------------------------------
// 3. 简单的星云背景 (通过大粒子模拟)
// ---------------------------------------------------------
const cloudGeometry = new THREE.BufferGeometry();
const cloudCount = isMobile ? 30 : 50;

const cloudPosArray = new Float32Array(cloudCount * 3);
const cloudSizesArray = new Float32Array(cloudCount);

for(let i = 0; i < cloudCount; i++) {
    const x = (Math.random() - 0.5) * 800;
    const y = (Math.random() - 0.5) * 400; // 稍微扁平一点
    const z = (Math.random() - 0.5) * 800 - 200; // 稍微靠后
    
    cloudPosArray[i*3] = x;
    cloudPosArray[i*3+1] = y;
    cloudPosArray[i*3+2] = z;
    
    cloudSizesArray[i] = Math.random() * 400 + 200;
}

cloudGeometry.setAttribute('position', new THREE.BufferAttribute(cloudPosArray, 3));
cloudGeometry.setAttribute('size', new THREE.BufferAttribute(cloudSizesArray, 1));

const cloudMaterial = new THREE.ShaderMaterial({
    uniforms: {
        color: { value: new THREE.Color(0x1a237e) }, // 深蓝紫色
        pointTexture: { value: getTexture() }
    },
    vertexShader: `
        attribute float size;
        varying float vAlpha;
        void main() {
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = size * (300.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
            vAlpha = 0.5 - (gl_Position.z / 1000.0); // 简单的深度透明度
        }
    `,
    fragmentShader: `
        uniform vec3 color;
        uniform sampler2D pointTexture;
        varying float vAlpha;
        void main() {
            gl_FragColor = vec4(color, 0.05); // 非常淡
            gl_FragColor = gl_FragColor * texture2D(pointTexture, gl_PointCoord);
        }
    `,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
});

const cloudMesh = new THREE.Points(cloudGeometry, cloudMaterial);
scene.add(cloudMesh);

// ---------------------------------------------------------
// 4. 添加大量 3D 立体星星 (InstancedMesh + Octahedron)
// ---------------------------------------------------------
const solidStarGeometry = new THREE.OctahedronGeometry(1, 0); // 钻石/八面体形状
// 改用 Standard 材质并开启 flatShading，这样才能看到棱角分明的立体感
const solidStarMaterial = new THREE.MeshStandardMaterial({ 
    color: 0xffffff, 
    roughness: 0.1, 
    metalness: 0.1,
    flatShading: true 
}); 

const solidStarsCount = isMobile ? 1200 : 2000;
const solidStarsMesh = new THREE.InstancedMesh(solidStarGeometry, solidStarMaterial, solidStarsCount);

const dummy = new THREE.Object3D();
const solidStarRotations = []; // 存储每个星星的旋转速度
const solidColors = [];

const colorPalette = [
    new THREE.Color(0xa1c4fd), // 浅蓝
    new THREE.Color(0xc2e9fb), // 淡青
    new THREE.Color(0xffffff), // 白
    new THREE.Color(0xe0c3fc), // 淡紫
];

for(let i = 0; i < solidStarsCount; i++) {
    // 随机位置 - 稍微靠近一点相机
    dummy.position.x = (Math.random() - 0.5) * 1000;
    dummy.position.y = (Math.random() - 0.5) * 1000;
    dummy.position.z = (Math.random() - 0.5) * 1000;
    
    // 随机旋转
    dummy.rotation.x = Math.random() * 2 * Math.PI;
    dummy.rotation.y = Math.random() * 2 * Math.PI;
    dummy.rotation.z = Math.random() * 2 * Math.PI;
    
    // 随机大小 - 显著增大！
    const scale = Math.random() * 5 + 2; // 2 ~ 7 的大小
    dummy.scale.set(scale, scale, scale);
    
    dummy.updateMatrix();
    solidStarsMesh.setMatrixAt(i, dummy.matrix);
    
    // 随机颜色
    const color = colorPalette[Math.floor(Math.random() * colorPalette.length)];
    solidStarsMesh.setColorAt(i, color);

    // 随机自转速度
    solidStarRotations.push({
        x: (Math.random() - 0.5) * 0.05, // 加快一点自转
        y: (Math.random() - 0.5) * 0.05,
        z: (Math.random() - 0.5) * 0.05
    });
}

scene.add(solidStarsMesh);


// ---------------------------------------------------------
// 5. 3D 爱心 (ExtrudeGeometry + InstancedMesh)
// ---------------------------------------------------------
const heartShape = new THREE.Shape();
const x = 0, y = 0;
heartShape.moveTo( x + 5, y + 5 );
heartShape.bezierCurveTo( x + 5, y + 5, x + 4, y, x, y );
heartShape.bezierCurveTo( x - 6, y, x - 6, y + 7, x - 6, y + 7 );
heartShape.bezierCurveTo( x - 6, y + 11, x - 3, y + 15.4, x + 5, y + 19 );
heartShape.bezierCurveTo( x + 12, y + 15.4, x + 16, y + 11, x + 16, y + 7 );
heartShape.bezierCurveTo( x + 16, y + 7, x + 16, y, x + 10, y );
heartShape.bezierCurveTo( x + 7, y, x + 5, y + 5, x + 5, y + 5 );

const heartGeometry = new THREE.ExtrudeGeometry( heartShape, { 
    depth: 2, 
    bevelEnabled: true, 
    bevelSegments: 2, 
    steps: 2, 
    bevelSize: 1, 
    bevelThickness: 1 
});
// 居中几何体
heartGeometry.center();

const heartMaterial = new THREE.MeshStandardMaterial({ 
    color: 0xff69b4, // 热粉色
    roughness: 0.4,
    metalness: 0.3,
    emissive: 0xff1493,
    emissiveIntensity: 0.2
});

const heartsCount = isMobile ? 30 : 50;
const heartsMesh = new THREE.InstancedMesh(heartGeometry, heartMaterial, heartsCount);
const heartScales = []; // 存储每个爱心的跳动参数

for(let i = 0; i < heartsCount; i++) {
    const pX = (Math.random() - 0.5) * 800;
    const pY = (Math.random() - 0.5) * 800;
    const pZ = (Math.random() - 0.5) * 800;
    
    dummy.position.set(pX, pY, pZ);
    
    // 随机初始旋转
    dummy.rotation.x = Math.PI; 
    dummy.rotation.z = Math.PI; 
    dummy.rotation.y = Math.random() * Math.PI;

    const scale = Math.random() * 0.5 + 0.5;
    dummy.scale.set(scale, scale, scale);
    
    dummy.updateMatrix();
    heartsMesh.setMatrixAt(i, dummy.matrix);
    
    heartScales.push({
        base: scale,
        speed: Math.random() * 2 + 2, // 跳动速度
        offset: Math.random() * Math.PI * 2 // 相位
    });
}
scene.add(heartsMesh);

// ---------------------------------------------------------
// 6. 漂浮情话 (Canvas Sprite)
// ---------------------------------------------------------
const loveQuotes = [
    "I Love You", "Forever", "My Star", 
    "Only You", "Sweet", "Dream", 
    "Destiny", "With You", "Eternity",
    "喜欢你", "星河入梦", "唯你", "一见钟情", "满眼是你",
    "愿满天星辰", "兜是你", "星月皆你", "万世浮沉", "你是人间", "理想三旬",
    "表白兜兜", "兜兜最美", "最爱兜兜", "兜兜", "守护兜兜",
    "💋", "💌", "🫂", "💍", "👩‍❤️‍👨", "🌹", "✨"
];

function createTextSprite(message) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const fontSize = 48;
    canvas.width = 512;
    canvas.height = 128;
    
    ctx.font = `Bold ${fontSize}px Arial, "Microsoft YaHei", "Segoe UI Emoji"`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    
    // 发光效果
    ctx.shadowColor = "rgba(255, 105, 180, 0.8)";
    ctx.shadowBlur = 10;
    ctx.fillStyle = "rgba(255, 255, 255, 1)";
    ctx.fillText(message, canvas.width / 2, canvas.height / 2);
    
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 0.9 });
    const sprite = new THREE.Sprite(material);
    
    // 随机位置
    sprite.position.set(
        (Math.random() - 0.5) * 600,
        (Math.random() - 0.5) * 600,
        (Math.random() - 0.5) * 600
    );
    
    // 随机大小
    sprite.scale.set(100, 25, 1); 
    
    return {
        mesh: sprite,
        speedY: (Math.random() * 0.2 + 0.1),
        speedX: (Math.random() * 0.2 - 0.1),
        speedZ: (Math.random() * 0.2 - 0.1),
        phase: Math.random() * Math.PI * 2
    };
}

const textSprites = [];
for(let i=0; i<30; i++) { // 增加数量
    const quote = loveQuotes[Math.floor(Math.random() * loveQuotes.length)];
    const spriteObj = createTextSprite(quote);
    scene.add(spriteObj.mesh);
    textSprites.push(spriteObj);
}

// ---------------------------------------------------------
// 7. 烟花系统 (Firework System)
// ---------------------------------------------------------
class FireworkParticle {
    constructor(x, y, z, color) {
        this.position = new THREE.Vector3(x, y, z);
        // 爆炸扩散速度
        const speed = Math.random() * 2 + 1;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI;
        
        this.velocity = new THREE.Vector3(
            speed * Math.sin(phi) * Math.cos(theta),
            speed * Math.sin(phi) * Math.sin(theta),
            speed * Math.cos(phi)
        );
        
        this.life = 1.0;
        this.decay = Math.random() * 0.01 + 0.015;
        this.color = color;
        
        // 粒子几何体
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0,0,0]), 3));
        const material = new THREE.PointsMaterial({
            color: this.color,
            size: 3,
            transparent: true,
            opacity: 1,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        
        this.mesh = new THREE.Points(geometry, material);
        this.mesh.position.copy(this.position);
        scene.add(this.mesh);
    }
    
    update() {
        this.velocity.y -= 0.05; // 重力
        this.mesh.position.add(this.velocity);
        this.life -= this.decay;
        this.mesh.material.opacity = this.life;
        
        if (this.life <= 0) {
            this.mesh.visible = false;
            scene.remove(this.mesh);
            return false; // 死亡
        }
        return true; // 存活
    }
}

class Firework {
    constructor() {
        this.reset();
    }
    
    reset() {
        this.phase = 'launch'; // launch, explode, dead
        // 随机发射点（底部）
        const x = (Math.random() - 0.5) * 400;
        const z = (Math.random() - 0.5) * 400;
        const y = -200;
        
        this.position = new THREE.Vector3(x, y, z);
        this.targetY = 100 + Math.random() * 100;
        
        // 发射时的火箭
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0,0,0]), 3));
        const material = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 5,
            transparent: true
        });
        this.rocket = new THREE.Points(geometry, material);
        this.rocket.position.copy(this.position);
        scene.add(this.rocket);
        
        this.particles = [];
        this.color = new THREE.Color().setHSL(Math.random(), 1, 0.6); // 随机鲜艳颜色
    }
    
    update() {
        if (this.phase === 'launch') {
            this.position.y += 4; // 上升速度
            this.rocket.position.copy(this.position);
            
            // 随机轻微晃动
            this.rocket.position.x += (Math.random() - 0.5);
            
            if (this.position.y >= this.targetY) {
                this.explode();
            }
        } else if (this.phase === 'explode') {
            // 更新所有粒子
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const alive = this.particles[i].update();
                if (!alive) {
                    this.particles.splice(i, 1);
                }
            }
            
            if (this.particles.length === 0) {
                this.phase = 'dead';
                this.reset(); // 循环播放
            }
        }
    }
    
    explode() {
        this.phase = 'explode';
        scene.remove(this.rocket);

        // 产生粒子
        const particleCount = 100;
        for (let i = 0; i < particleCount; i++) {
            this.particles.push(new FireworkParticle(this.position.x, this.position.y, this.position.z, this.color));
        }
        if (typeof triggerShake === 'function') triggerShake();
    }
}

const fireworks = [];
// 少量烟花，避免太乱
for(let i=0; i<(isMobile ? 2 : 3); i++) {
    setTimeout(() => {
        fireworks.push(new Firework());
    }, i * 2000);
}

function triggerShake(){
    cameraShake = isMobile ? 0.5 : 0.8;
}


// ---------------------------------------------------------
// 交互与动画
// ---------------------------------------------------------
let mouseX = 0;
let mouseY = 0;
let targetX = 0;
let targetY = 0;
let cameraShake = 0;

const windowHalfX = window.innerWidth / 2;
const windowHalfY = window.innerHeight / 2;

document.addEventListener('mousemove', (event) => {
    mouseX = (event.clientX - windowHalfX);
    mouseY = (event.clientY - windowHalfY);
});

// 鼠标滚轮缩放
document.addEventListener('wheel', (event) => {
    camera.position.z += event.deltaY * 0.1;
    // 限制缩放范围
    if(camera.position.z < 10) camera.position.z = 10;
    if(camera.position.z > 500) camera.position.z = 500;
});

// 触摸事件支持 (手机端)
document.addEventListener('touchstart', (event) => {
    if (event.touches.length === 1) {
        // event.preventDefault(); // 视情况开启，防止滚动
        mouseX = (event.touches[0].clientX - windowHalfX) * 3; // 增加灵敏度
        mouseY = (event.touches[0].clientY - windowHalfY) * 3;
    }
}, { passive: false });

document.addEventListener('touchmove', (event) => {
    if (event.touches.length === 1) {
        // event.preventDefault();
        mouseX = (event.touches[0].clientX - windowHalfX) * 3;
        mouseY = (event.touches[0].clientY - windowHalfY) * 3;
    }
}, { passive: false });



const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);

    const elapsedTime = clock.getElapsedTime();
    const deltaTime = clock.getDelta(); // 获取两帧之间的时间差 (注意：getElapsedTime 和 getDelta 不能混用太乱，这里重新获取 delta)
    // 修正：clock.getDelta() 会重置 oldTime，所以 getElapsedTime 依然是总时间。
    // 但是为了安全起见，我们只用 elapsedTime 来传给 shader，用一个固定步长或简单差值做流星。
    // 实际上 THREE.Clock 的 getDelta() 调用后会自动更新内部时间，所以这俩可以配合使用。
    
    // 更新 Shader 时间
    starsMaterial.uniforms.time.value = elapsedTime;

    const camOrbitR = isMobile ? 90 : 120;
    const camTargetX = Math.cos(elapsedTime * 0.05) * camOrbitR;
    const camTargetY = Math.sin(elapsedTime * 0.07) * 15;
    const camTargetZ = 100 + Math.sin(elapsedTime * 0.03) * 10;
    camera.position.x += 0.02 * (camTargetX - camera.position.x);
    camera.position.y += 0.02 * (camTargetY - camera.position.y);
    camera.position.z += 0.02 * (camTargetZ - camera.position.z);
    if (cameraShake > 0) {
        camera.position.x += (Math.random() - 0.5) * cameraShake;
        camera.position.y += (Math.random() - 0.5) * cameraShake;
        cameraShake *= 0.95;
        if (cameraShake < 0.01) cameraShake = 0;
    }
    camera.lookAt(0,0,0);

    // 交互平滑
    targetX = mouseX * 0.001;
    targetY = mouseY * 0.001;

    // 星空自转
    starMesh.rotation.y += 0.0002; // 稍微慢一点，更有沉浸感
    starMesh.rotation.x += 0.0001;
    farStarMesh.rotation.y += 0.0001;
    farStarMesh.rotation.x += 0.00005;
    milkyMesh.rotation.z += 0.00008;

    starMesh.rotation.y += 0.05 * (targetX - starMesh.rotation.y);
    starMesh.rotation.x += 0.05 * (targetY - starMesh.rotation.x);

    // 更新流星
    // 为了防止 delta 异常（比如切换标签页回来），限制最大 dt
    // 这里简单传 0.016 模拟 60fps 的步长，或者用一个独立的计时器
    shootingStars.forEach(star => star.update(0.02));

    // 更新 3D 星星的自转
    for(let i = 0; i < solidStarsCount; i++) {
        solidStarsMesh.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        
        dummy.rotation.x += solidStarRotations[i].x;
        dummy.rotation.y += solidStarRotations[i].y;
        dummy.rotation.z += solidStarRotations[i].z;
        
        dummy.updateMatrix();
        solidStarsMesh.setMatrixAt(i, dummy.matrix);
    }
    solidStarsMesh.instanceMatrix.needsUpdate = true;
    
    // 更新爱心跳动
    for(let i = 0; i < heartsCount; i++) {
        heartsMesh.getMatrixAt(i, dummy.matrix);
        dummy.matrix.decompose(dummy.position, dummy.quaternion, dummy.scale);
        
        // 心跳缩放计算
        const s = heartScales[i].base + Math.sin(elapsedTime * heartScales[i].speed + heartScales[i].offset) * 0.3;
        dummy.scale.set(s, s, s);
        
        // 缓慢自转
        dummy.rotation.y += 0.01;
        
        dummy.updateMatrix();
        heartsMesh.setMatrixAt(i, dummy.matrix);
    }
    heartsMesh.instanceMatrix.needsUpdate = true;
    
    // 更新漂浮文字
    textSprites.forEach(item => {
        item.mesh.position.y += item.speedY;
        item.phase += 0.02;
        item.mesh.position.x += Math.sin(item.phase) * item.speedX;
        item.mesh.position.z += Math.cos(item.phase) * item.speedZ;
        if(item.mesh.position.y > 300) item.mesh.position.y = -300;
    });

    pointLight.position.x = Math.cos(elapsedTime * 0.6) * 150;
    pointLight.position.y = Math.sin(elapsedTime * 0.8) * 60;
    pointLight.position.z = Math.sin(elapsedTime * 0.5) * 120;

    const hue = (Math.sin(elapsedTime * 0.1) * 0.1 + 0.6);
    cloudMaterial.uniforms.color.value.setHSL(hue, 0.6, 0.3);

    // 更新烟花
    fireworks.forEach(fw => fw.update());

    // 整体也跟着背景缓慢旋转
    solidStarsMesh.rotation.y += 0.0002;
    solidStarsMesh.rotation.x += 0.0001;
    solidStarsMesh.rotation.y += 0.05 * (targetX - solidStarsMesh.rotation.y);
    solidStarsMesh.rotation.x += 0.05 * (targetY - solidStarsMesh.rotation.x);
    
    heartsMesh.rotation.copy(solidStarsMesh.rotation); // 爱心层也跟着转

    renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});
