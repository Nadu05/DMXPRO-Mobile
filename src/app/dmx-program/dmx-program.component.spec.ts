import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { IonicModule, ToastController, NavController } from '@ionic/angular';
import { ActivatedRoute } from '@angular/router';

import { DmxProgramComponent } from './dmx-program.component';
import { SceneService } from '../../shared/scene.service';

describe('DmxProgramComponent', () => {
  let component: DmxProgramComponent;
  let fixture: ComponentFixture<DmxProgramComponent>;

  // --- minimal data the component expects ---
  const mockProgram = { duration: 600, effects: [] };

  // --- stubs/mocks for DI ---
  const sceneServiceStub = {
    getProgram: jasmine.createSpy('getProgram').and.returnValue(mockProgram),
    saveProgram: jasmine.createSpy('saveProgram')
  };

  const activatedRouteStub = {
    snapshot: {
      paramMap: {
        get: (key: string) => {
          switch (key) {
            case 'sceneId':   return '1';
            case 'lightType': return 'godox';
            case 'index':     return '0';
            default:          return null;
          }
        }
      }
    }
  };

  const toastElementStub = {
    present: () => Promise.resolve(),
    dismiss: () => Promise.resolve()
  } as any;

  const toastControllerStub = {
    create: jasmine.createSpy('create').and.returnValue(Promise.resolve(toastElementStub))
  };

  const navControllerStub = {
    back: jasmine.createSpy('back')
  };
  // ------------------------------------------

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [
        IonicModule.forRoot(),
        DmxProgramComponent // standalone component goes in imports
      ],
      providers: [
        { provide: ActivatedRoute, useValue: activatedRouteStub },
        { provide: SceneService,  useValue: sceneServiceStub },
        { provide: ToastController, useValue: toastControllerStub },
        { provide: NavController,   useValue: navControllerStub }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DmxProgramComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize color in the form', () => {
    const color = component.effectForm.get('color')?.value;
    expect(color).toBe('#3b82f6');
  });

  it('should update color when pickColor is called', () => {
    component.pickColor('#ff0000');
    expect(component.effectForm.get('color')?.value).toBe('#ff0000');
  });

  it('should open then close the color popover', () => {
    component.openColorPicker(new Event('click'));
    expect(component.isColorPopoverOpen).toBeTrue();
    component.pickColor('#00ff00');
    expect(component.isColorPopoverOpen).toBeFalse();
  });
});
