"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useAnimationControls, useReducedMotion } from "motion/react";
import styles from "./preview.module.css";

type Direction = "left" | "right" | "maybe";

export default function SwipeCard({children, label, left, right, maybe, hint, onChoice}:{
  children:ReactNode;
  label:string;
  left:string;
  right:string;
  maybe?:string;
  hint:string;
  onChoice:(direction:Direction)=>void;
}) {
  const controls=useAnimationControls();
  const reduced=useReducedMotion();
  const active=useRef(true);
  const choosing=useRef(false);
  const card=useRef<HTMLDivElement>(null);
  const [direction,setDirection]=useState<Direction|null>(null);
  const [locked,setLocked]=useState(false);

  useEffect(()=>{
    active.current=true;
    return ()=>{active.current=false};
  },[]);

  async function choose(value:Direction){
    if(choosing.current)return;
    choosing.current=true;
    setLocked(true);
    setDirection(value);
    if(!reduced){
      const sign=value==="left"?-1:1;
      const distance=Math.max(320,(card.current?.offsetWidth??320)*.95);
      await controls.start(value==="maybe"
        ? {opacity:0,scale:.95,y:-32,transition:{duration:.18}}
        : {opacity:0,x:sign*distance,rotate:sign*14,transition:{duration:.23,ease:"easeIn"}});
    }
    if(active.current)onChoice(value);
  }

  return <div className={styles.deck}>
    <p className={styles.swipeHint}>{hint}</p>
    <div className={styles.deckStage}>
      <motion.div ref={card} className={styles.draggable} role="group" aria-label={label} tabIndex={0}
        initial={false}
        animate={controls}
        drag={locked?false:"x"}
        dragConstraints={{left:0,right:0}}
        dragElastic={.85}
        dragMomentum={false}
        onDrag={(_,info)=>{
          if(!choosing.current)setDirection(info.offset.x>24?"right":info.offset.x< -24?"left":null);
        }}
        onDragEnd={(_,info)=>{
          if(choosing.current)return;
          const offset=info.offset.x;
          if(Math.abs(offset)>64||(Math.abs(offset)>24&&Math.abs(info.velocity.x)>470)){
            void choose(offset<0?"left":"right");
          }else setDirection(null);
        }}
        onKeyDown={event=>{
          if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
          event.preventDefault();
          void choose(event.key==="ArrowLeft"?"left":"right");
        }}>
        {children}
        {direction&&<span aria-hidden="true" className={styles.swipeStamp} data-direction={direction}>
          {direction==="left"?left:direction==="right"?right:maybe}
        </span>}
      </motion.div>
    </div>
    <div className={styles.swipes} data-two={!maybe}>
      <button type="button" disabled={locked} onClick={()=>void choose("left")}><span aria-hidden="true">× </span>{left}</button>
      {maybe&&<button type="button" disabled={locked} onClick={()=>void choose("maybe")}>{maybe}</button>}
      <button type="button" disabled={locked} onClick={()=>void choose("right")}><span aria-hidden="true">✓ </span>{right}</button>
    </div>
  </div>;
}
