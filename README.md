# 💻 Swapping in Operating Systems

An interactive web-based simulator that demonstrates **Swapping in Operating Systems**, a memory management technique in which processes are moved between Main Memory (RAM) and Secondary Storage.

Explore how Swap In and Swap Out operations work, understand memory allocation, and see what happens when available RAM is insufficient.

## 📌 Project Overview

This project provides a visual and interactive demonstration of process swapping using a simplified memory management model.

Users can select processes, perform swapping operations, monitor RAM usage, and understand how the operating system manages memory resources.

## 🎯 Objectives

- Understand the concept of swapping in Operating Systems.
- Visualize the movement of processes between RAM and secondary storage.
- Learn the difference between Swap In and Swap Out.
- Understand memory capacity and allocation.
- Explore what happens when insufficient RAM is available.

## ✨ Features

- **Interactive Memory Simulator:** Visual representation of RAM and secondary storage.
- **Swap In:** Move processes from secondary storage into RAM.
- **Swap Out:** Move processes from RAM into secondary storage.
- **Live Memory Statistics:** Monitor used RAM, free RAM, and swapping operations.
- **Memory Allocation Validation:** Prevent processes from entering RAM when insufficient space is available.
- **Activity Log:** Track successful and refused operations.
- **Reset Simulation:** Restore the initial memory configuration.
- **Animated Transitions:** Visualize process movement.
- **Dark Theme:** Switch between light and dark themes.

## 🧠 How Swapping Works

### 1. Swap Out
Moves a process from RAM to secondary storage, freeing up RAM for other processes.

### 2. Swap In
Moves a process from secondary storage into RAM when sufficient memory is available.

### 3. Memory Management
The simulator checks available RAM before allowing a process to enter memory.

## 🛠️ Technologies Used

- HTML5
- CSS3
- JavaScript
- DOM Manipulation
- CSS Animations / Web Animations API
- Node.js for testing

## 📂 Project Structure

```text
swapping-exhibition/
│
├── index.html
├── favicon.svg
│
├── css/
│   ├── base.css
│   ├── layout.css
│   └── simulator.css
│
├── js/
│   ├── engine.js
│   ├── simulator.js
│   └── site.js
│
└── tests/
    ├── engine-tests.js
    ├── animation-ui-tests.js
    └── experiment-ui-tests.js
```

## 🚀 How to Run

1. Clone the repository:

```bash
git clone YOUR_REPOSITORY_URL
```

2. Open the project folder.

3. Open `index.html` in your browser.

4. Select a process from RAM or secondary storage.

5. Choose Swap In or Swap Out to perform an operation.

6. Observe the memory statistics and activity log.

## 🧪 Testing

The project includes automated tests for memory management rules and simulator interactions.

Run the engine tests:

```bash
node tests/engine-tests.js
```

For UI tests, install jsdom:

```bash
npm install jsdom
```

Then run:

```bash
node tests/animation-ui-tests.js
node tests/experiment-ui-tests.js
```

## 📚 Learning Outcomes

Through this project, users can understand:

- Memory management fundamentals.
- Process allocation and deallocation.
- RAM utilization.
- Swap In and Swap Out operations.
- Memory constraints and allocation failures.
- JavaScript-based simulation development.

## 🔮 Future Improvements

- Complete the Guided Demo mode.
- Add more memory allocation scenarios.
- Improve the educational explanations and FAQ.
- Introduce additional process configurations.
- Add more advanced memory management visualizations.

## 👨‍💻 Author

Developed as an educational project to demonstrate memory management and swapping concepts in Operating Systems.

## ⭐ Support

If you find this project useful, consider giving the repository a star!

---

**Made for learning. Built for understanding.**
