/* SPDX-License-Identifier: MIT
 * Two original classroom puzzles. The same renderer runs in the browser
 * as ARM926 code inside Firebird, or in the Ndless build on a handheld.
 */
#include "games.h"

uint16_t game_screen[240][320];
typedef uint16_t Color;
#define RGB(c) ((Color)((((c)>>19)<<11)|((((c)>>10)&63)<<5)|(((c)>>3)&31)))
#define INK RGB(0x11152f)
#define NIGHT RGB(0x202448)
#define PANEL RGB(0x343960)
#define LILAC RGB(0x858ac9)
#define WHITE RGB(0xf8f4e6)
#define GOLD RGB(0xffbf55)
#define FIRE RGB(0xf77550)
#define CYAN RGB(0x74ede4)
#define PINE RGB(0x21768b)

static void rect(int x,int y,int w,int h,Color c) {
    for(int j=y;j<y+h;j++) if((unsigned)j<240)
        for(int i=x;i<x+w;i++) if((unsigned)i<320) game_screen[j][i]=c;
}

/* Hand-drawn five-column letterforms. Bits in a row are read left to right. */
static const uint8_t font[][7]={
    {14,17,19,21,25,17,14},{4,12,4,4,4,4,14},{14,17,1,2,4,8,31},
    {30,1,1,14,1,1,30},{2,6,10,18,31,2,2},{31,16,30,1,1,17,14},
    {6,8,16,30,17,17,14},{31,1,2,4,8,8,8},{14,17,17,14,17,17,14},
    {14,17,17,15,1,2,12},
    {14,17,17,31,17,17,17},{30,17,17,30,17,17,30},{15,16,16,16,16,16,15},
    {30,17,17,17,17,17,30},{31,16,16,30,16,16,31},{31,16,16,30,16,16,16},
    {15,16,16,19,17,17,15},{17,17,17,31,17,17,17},{14,4,4,4,4,4,14},
    {7,2,2,2,2,18,12},{17,18,20,24,20,18,17},{16,16,16,16,16,16,31},
    {17,27,21,21,17,17,17},{17,25,25,21,19,19,17},{14,17,17,17,17,17,14},
    {30,17,17,30,16,16,16},{14,17,17,17,21,18,13},{30,17,17,30,20,18,17},
    {15,16,16,14,1,1,30},{31,4,4,4,4,4,4},{17,17,17,17,17,17,14},
    {17,17,17,17,17,10,4},{17,17,17,21,21,21,10},{17,17,10,4,10,17,17},
    {17,17,10,4,4,4,4},{31,1,2,4,8,16,31},
    {0,4,4,0,4,4,0},{0,0,0,31,0,0,0},{1,1,2,4,8,16,16},
    {0,4,4,31,4,4,0},{0,4,2,31,2,4,0},{0,0,0,0,0,4,4}
};
static void letter(int x,int y,char ch,Color c,int s) {
    if(ch==' ')return;
    int i=ch>='A'&&ch<='Z'?ch-'A'+10:ch>='0'&&ch<='9'?ch-'0':
        ch==':'?36:ch=='-'?37:ch=='/'?38:ch=='+'?39:ch=='>'?40:41;
    for(int j=0;j<7;j++)for(int k=0;k<5;k++)
        if(font[i][j]&(16>>k))rect(x+s*k,y+s*j,s,s,c);
}
static void text(int x,int y,const char *str,Color c,int s) {
    while(*str){letter(x,y,*str++,c,s);x+=s*6;}
}
static void center(int x,int y,const char *str,Color c,int s) {
    int n=0;
    while(str[n])n++;
    text(x-(6*n-1)*s/2,y,str,c,s);
}
static void number(int x,int y,int n,Color c,int s) {
    char str[8]={0};
    int j=6,minus=n<0;
    if(minus)n=-n;
    do{str[j--]=(char)('0'+n%10);n/=10;}while(n&&j>=1);
    if(minus)str[j--]='-';
    center(x,y,str+j+1,c,s);
}
static void tile(int x,int y,int w,int h,Color c) {
    rect(x+3,y,w-6,h,c);rect(x,y+3,w,h-6,c);rect(x+1,y+1,w-2,h-2,c);
}
static void star(int x,int y,Color c){
    rect(x-1,y-5,3,11,c);rect(x-5,y-1,11,3,c);rect(x-2,y-2,5,5,c);
    rect(x-1,y-1,3,3,WHITE);
}
static void firefly(int x,int y) {
    tile(x-10,y-8,7,8,CYAN);tile(x+3,y-8,7,8,CYAN);
    tile(x-7,y-6,14,14,FIRE);tile(x-5,y-6,10,11,GOLD);
    rect(x-3,y-3,2,4,INK);rect(x+2,y-3,2,4,INK);
    rect(x-1,y+2,2,1,INK);
}
static void pine(int x,int y,Color c) {
    rect(x-1,y-10,3,11,c);
    for(int j=0;j<8;j++)rect(x-j,y-22+2*j,1+2*j,3,c);
}
static void background(unsigned game,int level) {
    for(int y=0;y<240;y++)for(int x=0;x<320;x++)
        game_screen[y][x]=(y<29||y>=211)?INK:NIGHT;
    for(int i=0;i<73;i++)rect((i*233)%320,31+i*127%175,1,1,LILAC);
    for(int i=0;i<35;i++)pine((i*39)%320,207-(i*29)%10,INK);
    rect(0,201,320,10,INK);
    text(12,8,game==BEAM_GROVE?"BEAM GROVE":"NUMBER HOP",WHITE,2);
    text(238,11,"LEVEL",LILAC,1);
    number(282,8,level+1,GOLD,2);
    text(294,11,"/ 8",WHITE,1);
}
static const int dx[]={1,0,-1,0},dy[]={0,1,0,-1};

/* Beam Grove. Each row describes mirror locations in the order the
 * light visits them in a solution. Mirrors turn a ray by 90 degrees. */
typedef struct {uint8_t count, at[10], flipped;} Grove;
static const Grove woods[]={
    {2,{22,8},1},
    {4,{0,21,25,11},6},
    {4,{28,7,9,23},11},
    {6,{14,0,3,31,33,12},26},
    {6,{7,28,32,4,6,20},51},
    {8,{0,21,24,10,12,33,34,27},150},
    {8,{29,15,19,5,2,9,13,34},93},
    {10,{21,0,4,18,16,30,33,12,13,27},186}
};
static int level,won,selected,mirror[35],moves;
static unsigned flips;
static void setup_beam(void) {
    const Grove *g=&woods[level];
    int dir=RIGHT;
    for(int i=0;i<35;i++) mirror[i]=0;
    for(int i=0;i<g->count;i++) {
        int a=g->at[i],b=i+1<g->count?g->at[i+1]:a;
        int next=a==b?RIGHT:a/7==b/7?(a<b?RIGHT:LEFT):(a<b?DOWN:UP);
        mirror[a]=((dir-1)^(next-1))==1?1:2;
        if(flips&(1u<<i))mirror[a]=3-mirror[a];
        dir=next;
    }
}
static int trace(int draw) {
    const Grove *g=&woods[level];
    int x=-1,y=g->at[0]/7,dir=0;
    for(int step=0;step<150;step++) {
        int nx=x+dx[dir],ny=y+dy[dir];
        if(draw) {
            int a=64+32*(nx<x?nx:x),b=58+32*(ny<y?ny:y);
            int w=nx==x?1:33,h=ny==y?1:33;
            rect(a-2,b-2,w+4,h+4,FIRE);rect(a-1,b-1,w+2,h+2,GOLD);rect(a,b,w,h,WHITE);
        }
        if(nx==7)return ny==g->at[g->count-1]/7;
        if(nx<0||ny<0||ny>=5)break;
        x=nx;y=ny;
        if(mirror[x+7*y])dir^=mirror[x+7*y]==1?1:3;
    }
    return 0;
}
static void beam(unsigned key) {
    const Grove *g=&woods[level];
    if(key==START||key==RETRY) {selected=moves=0;flips=g->flipped;}
    if(key>=TAP)for(int i=0;i<g->count;i++)if(g->at[i]==key-TAP){selected=i;key=PLAY;break;}
    if(key==PLAY) {flips^=1u<<selected;if(moves<999)moves++;}
    if(key==RIGHT||key==DOWN)selected=(selected+1)%g->count;
    if(key==LEFT||key==UP)selected=(selected+g->count-1)%g->count;
    setup_beam();
    won=trace(0);
    for(int i=0;i<35;i++) {
        int x=64+i%7*32,y=58+i/7*32;
        if(g->at[selected]==i)tile(x-16,y-16,32,32,GOLD);
        tile(x-14,y-14,29,29,mirror[i]?PANEL:INK);
        rect(x,y,1,1,LILAC);
    }
    trace(1);
    for(int i=0;i<35;i++)if(mirror[i]) {
        int x=64+i%7*32,y=58+i/7*32;
        for(int s=-9;s<=9;s++) {
            int r=mirror[i]==1?s:-s;
            rect(x+s-2,y+r-2,6,6,PINE);rect(x+s-1,y+r-1,3,3,CYAN);
            rect(x+s-1,y+r-1,1,1,WHITE);
        }
    }
    firefly(29,58+32*(g->at[0]/7));
    int end=58+32*(g->at[g->count-1]/7);
    tile(279,end-11,22,22,won?PINE:PANEL);star(290,end,won?GOLD:CYAN);
    rect(0,208,320,32,INK);
    center(160,212,"ARROWS SELECT   ENTER FLIPS   R RETRY",WHITE,1);
    center(160,226,"GUIDE THE BEAM TO THE STAR",GOLD,1);
}

/* Number Hop. A seeded path picks the target, so every puzzle has at
 * least one solution. A different route with the same sum also wins. */
static int values[20],route[8],target,total;
static uint32_t seed;
static unsigned pick(unsigned n) {
    seed=1664525u*seed+1013904223u;
    return (seed>>12)%n;
}
static void setup_hop(void) {
    seed=932194u+level*317;
    for(int i=0;i<20;i++)values[i]=(int)pick(level<4?9:15)+(level<4?1:-5);
    moves=route[0]=total=values[0]=0;
    int i=0;
    target=0;
    while(i<19) {
        i+=i%5==4?5:i>=15?1:pick(2)?5:1;
        target+=values[i];
    }
}
static void hop(unsigned key) {
    if(key==START||key==RETRY)setup_hop();
    int pos=route[moves];
    if(key>=TAP) {
        int next=(int)key-TAP;
        key=next==pos+1?RIGHT:next==pos+5?DOWN:moves&&next==route[moves-1]?UNDO:REFRESH;
    }
    if((key==UNDO||key==LEFT||key==UP)&&moves>0) {total-=values[pos];pos=route[--moves];}
    if((key==RIGHT&&pos%5<4)||(key==DOWN&&pos<15)) {
        pos+=key==RIGHT?1:5;
        total+=values[pos];route[++moves]=pos;
    }
    won=pos==19&&total==target;
    text(60,42,"SUM",CYAN,1);number(105,38,total,WHITE,2);
    text(173,42,"TARGET",GOLD,1);number(238,38,target,GOLD,2);
    for(int i=0;i<20;i++) {
        int x=64+i%5*48,y=75+i/5*35,visited=0;
        for(int j=0;j<=moves;j++)if(route[j]==i)visited=1;
        if(i==19)tile(x-23,y-17,46,34,GOLD);
        tile(x-21,y-15,42,30,visited?PINE:INK);
        if(i==pos)firefly(x,y);
        else if(i==0)star(x,y,GOLD);
        else number(x,y-7,values[i],visited?CYAN:i==19?GOLD:WHITE,2);
    }
    center(160,211,pos==19?"TRY ANOTHER ROUTE":"MOVE RIGHT OR DOWN TO MATCH THE TARGET",pos==19?GOLD:WHITE,1);
    center(160,226,"LEFT OR UP UNDO     R RETRY",CYAN,1);
}

unsigned game_step(unsigned game,unsigned key) {
    if(key==START){level=won=0;}
    if(won&&(key==PLAY||key>=TAP)){level=(level+1)%8;won=0;key=START;}
    else if(won&&key!=RETRY)key=REFRESH;
    background(game,level);
    if(game==BEAM_GROVE)beam(key);
    else hop(key);
    if(won) {
        tile(41,87,238,66,GOLD);tile(44,90,232,60,INK);
        center(160,102,level==7?"ALL LEVELS CLEAR":"LEVEL CLEAR",GOLD,2);
        center(160,128,level==7?"ENTER TO PLAY AGAIN":"ENTER FOR NEXT LEVEL",WHITE,1);
    }
    return (unsigned)level | ((unsigned)won<<8) | ((unsigned)moves<<16);
}
